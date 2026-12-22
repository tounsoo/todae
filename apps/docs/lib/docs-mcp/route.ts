import type { McpServer, McpServerOptions } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createMcpHandler } from 'mcp-handler';
import { z } from 'zod';
import { BUILD_TIMEOUT_MS, MAX_BYTES, MAX_FILES, baseContrast, buildTokenFiles, resumeBuild, type TokensRunner } from './build';
import { VERSION_RE, getChanges } from './changes';
import { MAX_SNIPPET_CHARS, checkUsage } from './check-usage';
import { GUIDE_TOPICS, getGuide } from './guides';
import { getRecipe, listRecipes } from './recipes';
import { presentScaffold, scaffoldDesignSystem } from './scaffold';
import {
  BUILD_TOOL,
  BUILD_TOOL_INPUT_ELEMENTS,
  MAX_REQUEST_BYTES,
  MAX_REQUEST_DEPTH,
  MAX_REQUEST_ELEMENTS,
  MAX_REQUEST_KEY_LENGTH,
  MAX_REQUEST_TOOL_CALLS,
  TOOL_INPUT_ELEMENTS,
  countElements,
  hasMoreKeysThan,
  inspectBody,
  readBody,
  toolCalls,
} from './limits';
import { LAYERS, getToken, listTokens } from './tokens';
import { deliver } from './budget';
import { readExample } from './read';
import { presentSearch } from './search';
import { getComponent, getDocsPage, listComponents, whenToUse } from './tools';
import { RELEASE } from '../version';

const name = z.string().trim().min(1).max(80);
/** The longest file name build_tokens takes. */
const MAX_FILE_NAME = 200;
const pageQuery = z.string().trim().min(1).max(300);
const sectionName = z.string().trim().min(1).max(160).optional();
const includeCode = z.boolean().optional();
const offset = z.number().int().min(0).optional();
const pageRead = { section: sectionName, includeCode, offset };
const tokenPath = z.string().trim().min(1).max(120);
const contextName = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/).max(40);
const oklch = z.tuple([z.number().min(0).max(1), z.number().min(0).max(0.5), z.number().min(0).max(360)]);
const colorMap = z.record(tokenPath, oklch);
/** Token values by path, each a DTCG `$value` or a `$ref` alias; the token build checks each against its type. */
const tokenValues = z.record(tokenPath, z.union([z.number(), z.string(), z.array(z.unknown()), z.record(z.string(), z.unknown())]));
const version = z.string().trim().regex(VERSION_RE, 'Use a version such as 0.2.0');

function ok(data: unknown) {
  // One budget for every tool. Size stays on nav, so a field named tokens (the catalog) is left alone.
  // A result that already names its next calls keeps them.
  if (data && typeof data === 'object' && !('nav' in data)) {
    Object.assign(data, {
      nav: {
        what: 'result',
        tokens: 0,
        chars: 0,
        next: [{ tool: 'search_docs', arguments: { query: 'todae' }, why: 'Search when the next call is not named on this result.' }],
      },
    });
  }
  return { content: [{ type: 'text' as const, text: deliver(data) }] };
}

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : 'Tool failed';
  return { isError: true as const, content: [{ type: 'text' as const, text: message }] };
}

const buildTokensArguments = {
  // zod 3 checks every key of a record, so a call with far too many files is refused before that check.
  files: z.preprocess((value, context) => {
    if (!hasMoreKeysThan(value, MAX_FILES)) return value;
    context.addIssue({ code: z.ZodIssueCode.custom, message: `At most ${MAX_FILES} files` });
    return z.NEVER;
  }, z.record(z.string().max(MAX_FILE_NAME), z.unknown())),
  resolver: z.string().max(200).optional(),
  scope: z.string().max(200).optional(),
  offset: z.number().int().min(0).optional(),
  field: z.enum(['css', 'overrideTypes']).optional(),
};

const serverInfo = { name: 'todae-docs', version: RELEASE.version };

function registerTools(server: McpServer, run: TokensRunner | undefined) {
  server.tool(
    'search_docs',
    'Start here when you do not know a slug. Ranked hits across the English pages, sections, components, props, hooks, recipes, examples and tokens. Each hit has title, kind, ref (a slug or slug#anchor), a short snippet and tokens, the chars/4 cost of fetching it. Then get_docs_page with that ref, get_component for a prop or component, get_token for a token path, or get_example for a file. limit defaults to 8.',
    { query: pageQuery, limit: z.number().int().min(1).max(20).optional() },
    async ({ query, limit }) => {
      try {
        return ok(presentSearch(query, limit ? { limit } : {}));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'list_components',
    'List Todae components from the published docs schema. For a task in ordinary words, call search_docs first. A long list comes back with a cursor. Pass cursor.offset for the next page. Walking the pages returns the whole catalog.',
    { offset },
    async ({ offset: from }) => {
      try {
        return ok(listComponents({ offset: from ?? 0 }));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_component',
    'Props and parts for one component, part or hook. Cheap: usually a few hundred tokens. Call this for "what props does X take", not get_docs_page. An unknown name returns close search hits. For how the parts fit together, get_docs_page then get_example.',
    { name },
    async ({ name: componentName }) => {
      try {
        return ok(getComponent(componentName));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'when_to_use',
    'The When to use and When not to use copy as fields. Does not infer missing copy. For the rest of the page, get_docs_page.',
    { name },
    async ({ name: componentName }) => {
      try {
        return ok(whenToUse(componentName));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_docs_page',
    'Read one English docs page or one section. Pass a slug, a slug#anchor, a docs URL, or a component name such as useTooltip. section is an anchor or a heading. A path that starts with ko/ returns the English page at the rest of that path. Names are matched ignoring case, spaces and dashes. A page over 4000 tokens (chars/4) returns an outline, the intro, and a token count per section instead of the whole page. Each example is a stub (file, what it shows, lines, tokens); call get_example for the source. includeCode inlines that source when you really want it, still under the 40000 character response budget. An unknown name returns search hits, not a bare error.',
    { name: pageQuery, ...pageRead },
    async ({ name: query, section, includeCode: code, offset: from }) => {
      try {
        return ok(getDocsPage(query, { ...(section ? { section } : {}), ...(code ? { includeCode: code } : {}), ...(from ? { offset: from } : {}) }));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_example',
    'The source of one example file a page stub names, with line numbers. page is the slug (or slug#anchor); file is the file name, such as SchedulerExample.tsx. startLine and endLine are 1-based and inclusive. A long file returns a window and cursor.startLine for the next call. Prefer this over includeCode.',
    {
      page: pageQuery,
      file: z.string().trim().min(1).max(200),
      startLine: z.number().int().min(1).optional(),
      endLine: z.number().int().min(1).optional(),
    },
    async ({ page, file, startLine, endLine }) => {
      try {
        return ok(readExample(page, file, { ...(startLine ? { startLine } : {}), ...(endLine ? { endLine } : {}) }));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'list_recipes',
    "List Todae's recipes: copyable code on the docs site that puts Todae's exports together for a product flow, such as a data table, a wizard or a chat reply's reasoning. Recipes are not package exports. Each row has the recipe's summary and the exports its code uses.",
    async () => {
      try {
        return ok(listRecipes());
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_recipe',
    'One recipe by name (data-table) or title (Data table). Same shape as get_docs_page: section, example stubs, and an outline when the page is over 4000 tokens. includeCode inlines the example. Unknown names return search hits. Call list_recipes only to see every recipe.',
    { name, ...pageRead },
    async ({ name: recipe, section, includeCode: code, offset: from }) => {
      try {
        return ok(getRecipe(recipe, { ...(section ? { section } : {}), ...(code ? { includeCode: code } : {}), ...(from ? { offset: from } : {}) }));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'list_tokens',
    "List Todae's tokens from its token catalog: path, type, layer, context, the set or modifier that declares it (with the context for a button variant), CSS custom property, CSS value and description. Filter by a path prefix such as \"color.accent\" or by layer. limit is the most rows in one page (default 200, at most 500). A long list comes back with cursor.offset. Pass that offset to list_tokens for the next page. Walking the pages returns every matching row.",
    {
      prefix: tokenPath.optional(),
      layer: z.enum(LAYERS).optional(),
      limit: z.number().int().min(1).max(500).optional(),
      offset: z.number().int().min(0).optional(),
    },
    async (options) => {
      try {
        return ok(listTokens(options));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_token',
    'Get one token: what it is for, the set or modifier that declares it (where a company overrides it) with the context for a button variant, its value in each context (such as light and dark) and the tokens whose values read it.',
    { path: tokenPath },
    async ({ path }) => {
      try {
        return ok(getToken(path));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_contrast_pairs',
    "Todae's APCA contrast pairs, each with its minimum Lc and the Lc Todae's base theme measures in every appearance. A pair with `over` is measured over each surface its background can sit on, since that background may be translucent. A company token package inherits these pairs and may change a pair's minimum or add pairs.",
    async () => {
      try {
        return ok(await baseContrast());
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'build_tokens',
    `Run todae-tokens build on a company token package layered on Todae's, with the same checks. \`files\` maps each .json file's path inside the token folder to its JSON, at most ${MAX_FILES} files and ${MAX_BYTES / 1024} KB. \`resolver\` is the resolver's path among them (default "resolver.json"); scaffold_design_system's tokenFiles fit as they are. \`scope\`, a CSS selector such as ".brand-acme", builds a theme that applies only inside the elements it matches, so several themes can share a page. Returns the theme CSS and the ThemeProvider override types, or the build error, which lists any contrast pairs that fail. A result over the 40000 character budget comes back with a cursor: pass cursor.field and cursor.offset to read the next slice. A build that runs longer than ${BUILD_TIMEOUT_MS / 1000} seconds is stopped, and a call that arrives while the server is busy with other builds is refused; try it again a few seconds later. Nothing is stored.`,
    buildTokensArguments,
    async ({ files, resolver, scope, offset: from, field }) => {
      try {
        const built = await buildTokenFiles(files, { ...(resolver ? { resolver } : {}), ...(scope === undefined ? {} : { scope }), ...(run ? { run } : {}) });
        return ok(resumeBuild(built, from ? { offset: from, ...(field ? { field } : {}) } : undefined));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'scaffold_design_system',
    'Draft the starter files of a design system on Todae, laid out like the Fernway example: a company resolver, token files for replaced appearance colors, core values (core: radius, font, space, motion and any other core token, by path), contract values (contract: component tokens such as button.base.radius, card.shadow or motion.popup.duration.enter, by path), new button variants (copies of secondary, which contract paths under button.<variant>. change) and densities (copies of comfortable), and TypeScript declarations for them. A core or contract value is a DTCG $value, such as {"value":0.5,"unit":"rem"}, ["Inter","sans-serif"], {"value":200,"unit":"ms"} or [0.2,0,0,1]. A contract value may instead be an alias such as {"$ref":"#/radius/full/$value"}; core takes no alias, since it is declared on :root. list_tokens gives each path\'s type. When the draft fits, returns tokenFiles and otherFiles, the shape build_tokens takes, plus whether those files build. A draft over the 40000 character budget comes back one file at a time. The first next call is this tool again, with the original arguments plus cursor.offset, and cursor.char when a file continues. Pass that call as it is. Save the files yourself; nothing is written to your machine.',
    {
      name: contextName,
      colors: z.object({ light: colorMap, dark: colorMap }).optional(),
      buttonVariants: z.array(contextName).max(8).optional(),
      densities: z.array(contextName).max(8).optional(),
      core: tokenValues.optional(),
      contract: tokenValues.optional(),
      offset,
      char: z.number().int().min(0).optional(),
    },
    async ({ offset: from, char, ...options }) => {
      try {
        return ok(presentScaffold(await scaffoldDesignSystem(options, run ? { run } : {}), from ?? 0, char ?? 0, options));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_guide',
    'A guide page: get-started, build-on-todae, tokens, css-layers, composition, platform, performance, mcp or a2ui. Same reads as get_docs_page (section, stubs). a2ui returns the whole page, the basic-catalog mapping and the example, in one call. Prefer search_docs when you do not know the topic.',
    { topic: z.enum(GUIDE_TOPICS), ...pageRead },
    async ({ topic, section, includeCode: code, offset: from }) => {
      try {
        return ok(getGuide(topic, { ...(section ? { section } : {}), ...(code ? { includeCode: code } : {}), ...(from ? { offset: from } : {}) }));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'get_changes',
    "What changed in @tounsoo/todae's released versions after `from` (the installed version, such as 0.2.0, not a range such as ^0.2.0), up to `to` (default: the latest release), from the package's changelog. Returns each release oldest first, with its breaking changes apart from the rest, so an agent upgrading a project can apply each break in order. A long range comes back with a cursor. Pass cursor.offset for the next releases. Walking them returns the whole range. Before 1.0 a minor release is the breaking one.",
    { from: version, to: version.optional(), offset },
    async ({ offset: from, ...options }) => {
      try {
        return ok(getChanges({ ...options, offset: from ?? 0 }));
      } catch (error) {
        return fail(error);
      }
    },
  );
  server.tool(
    'check_usage',
    'Validate a TypeScript/JSX snippet, a CSS snippet, or both against @tounsoo/todae\'s component schema, composition rules and token catalog before shipping code. Catches non-existent imports, default imports and invalid subpaths (pointing recipes such as DataTable or Combobox to get_recipe), bare namespace renders such as <Button>, nested namespaces such as <Field.Button.Root>, unknown compound parts such as <Tooltip.Trigger> or <Field.Input>, renamed form props (isDisabled, isInvalid, error), missing required props, invalid enum prop values, <Field.Root role="button">, <Label.Root>/<Description.Root>/<ErrorMessage.Root> nested inside <Field.Root>, <Field.Icon>/<Field.Affix> side props, <Field.Root>/<Popover.Root> nesting, <Field.TextInput type="number"> and type="hidden", invalid render functions or targets across render-prop parts, unlabeled icon-only buttons, unknown --todae-* CSS variables, @theme without inline referencing --todae-*, and Tailwind CSS imports without a preceding @layer order putting base before todae before utilities. Returns issues with line numbers, fixes and follow-up calls. Pass cursor.offset with the same snippets to page a long issue list.',
    {
      code: z.string().max(MAX_SNIPPET_CHARS).optional(),
      css: z.string().max(MAX_SNIPPET_CHARS).optional(),
      offset,
    },
    async ({ code, css, offset: from }) => {
      try {
        return ok(
          checkUsage({
            ...(code !== undefined ? { code } : {}),
            ...(css !== undefined ? { css } : {}),
            ...(from !== undefined ? { offset: from } : {}),
          }),
        );
      } catch (error) {
        return fail(error);
      }
    },
  );
}

function createHandler(maxToolInputElements: number, run: TokensRunner | undefined) {
  // createMcpHandler's parameter type omits maxToolInputElements and still forwards it to McpServer.
  const options = { serverInfo, maxToolInputElements } satisfies McpServerOptions & {
    serverInfo: typeof serverInfo;
    maxToolInputElements: number;
  };
  return createMcpHandler((server) => registerTools(server, run), options, { basePath: '/api', disableSse: true });
}

// The endpoint's answers are for one caller and one call, so no cache keeps them.
// no-transform keeps proxies from buffering or rewriting a streamed answer, as the SDK's own header asked.
const NO_STORE = 'no-store, no-transform';

export function withHeaders(response: Response, set: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(set)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function noStore(response: Response): Response {
  return withHeaders(response, { 'cache-control': NO_STORE });
}

function jsonRpcError(status: number, code: number, message: string, id: string | number | null = null): Response {
  return Response.json({ jsonrpc: '2.0', error: { code, message }, id }, { status, headers: { 'cache-control': NO_STORE } });
}

/** The id of a body that is one JSON-RPC request, so an error about it can name it; a batch gets null. */
function requestId(body: unknown): string | number | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { id } = body as { id?: unknown };
  return typeof id === 'string' || typeof id === 'number' ? id : null;
}

/**
 * The MCP endpoint's GET and POST. `run` runs the token builds of build_tokens and scaffold_design_system, in a child
 * process by default. The handlers are made on the first request, since mcp-handler starts a timer when it makes one.
 */
export function createMcpRoute({ run }: { run?: TokensRunner } = {}) {
  let handlersByCap: { tool: (request: Request) => Promise<Response>; build: (request: Request) => Promise<Response> } | undefined;
  // One cap for every server would let any tool take as many elements as build_tokens' files can hold, and zod 3
  // checks every element of an oversized array after its .max() fails, so a small tool gets the small cap.
  const handlers = () => (handlersByCap ??= { tool: createHandler(TOOL_INPUT_ELEMENTS, run), build: createHandler(BUILD_TOOL_INPUT_ELEMENTS, run) });

  async function POST(request: Request): Promise<Response> {
    const text = await readBody(request);
    if (text === null) return jsonRpcError(413, -32600, `Request body is larger than ${MAX_REQUEST_BYTES / 1024} KB`);
    // mcp-handler never answers a body that isn't JSON or that nests too deeply, so the call would hang until
    // maxDuration; answer it here as the transport answers a parse error.
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return jsonRpcError(400, -32700, 'Parse error: the request body is not JSON');
    }
    const id = requestId(body);
    const calls = toolCalls(body);
    if (calls.length > MAX_REQUEST_TOOL_CALLS) {
      return jsonRpcError(400, -32600, `A request may make at most ${MAX_REQUEST_TOOL_CALLS} tool calls`, id);
    }
    const building = calls.length > 0 && calls.every((call) => call.name === BUILD_TOOL);
    const buildFiles = new Set<object>();
    for (const call of calls) {
      const value = call.name === BUILD_TOOL ? (call.arguments as { files?: unknown } | null | undefined)?.files : undefined;
      if (!value || typeof value !== 'object') continue;
      // The SDK walks every file name before build_tokens' own schema counts them, so the count comes first.
      if (building && hasMoreKeysThan(value, MAX_FILES)) {
        return jsonRpcError(400, -32602, `build_tokens takes at most ${MAX_FILES} files`, id);
      }
      buildFiles.add(value);
    }
    const files = building ? buildFiles : new Set<object>();
    // In a request that mixes build_tokens with other tools, its files count like any other arguments. Say so
    // when that is what a limit caught, so a caller knows sending the build alone would pass.
    const mixed = (filesAreTheCause: () => boolean) =>
      !building && buildFiles.size > 0 && filesAreTheCause()
        ? '; build_tokens files only get their own limits when every tool call in the request is build_tokens'
        : '';
    const filesFitAsFiles = () =>
      [...buildFiles].every((value) => !hasMoreKeysThan(value, MAX_FILES) && Object.keys(value).every((key) => key.length <= MAX_FILE_NAME)) &&
      inspectBody(body, buildFiles) === null;
    // The SDK checks every message before a tool's own limit runs, so the body is measured whole here, once.
    switch (inspectBody(body, files)) {
      case 'deep':
        return jsonRpcError(400, -32600, `Request nests deeper than ${MAX_REQUEST_DEPTH} levels`, id);
      case 'elements':
        return jsonRpcError(400, -32600, `Request holds more than ${MAX_REQUEST_ELEMENTS} elements outside build_tokens files${mixed(filesFitAsFiles)}`, id);
      case 'key':
        return jsonRpcError(400, -32600, `Request holds an object key longer than ${MAX_REQUEST_KEY_LENGTH} characters outside build_tokens files${mixed(filesFitAsFiles)}`, id);
      case 'file-bytes':
        return jsonRpcError(400, -32602, `The files in this request total more than ${MAX_BYTES / 1024} KB`, id);
      case 'file-elements':
        return jsonRpcError(400, -32602, `The files in this request hold more than ${BUILD_TOOL_INPUT_ELEMENTS} elements in all`, id);
    }
    const elements = building ? BUILD_TOOL_INPUT_ELEMENTS : TOOL_INPUT_ELEMENTS;
    // The server checks each call on its own, so a batch's calls share one cap here.
    if (calls.length > 1 && countElements(calls.map((call) => call.arguments), elements) > elements) {
      // Everything but the build calls' files, which would get their own limits in a request of their own.
      const withoutFiles = calls.map(({ name, arguments: args }) => {
        if (name !== BUILD_TOOL || !args || typeof args !== 'object' || Array.isArray(args)) return args;
        const { files: _files, ...rest } = args as Record<string, unknown>;
        return rest;
      });
      const othersFit = () => countElements(withoutFiles, elements) <= elements && filesFitAsFiles();
      return jsonRpcError(400, -32602, `The tool calls in this request hold more than ${elements} elements in all${mixed(othersFit)}`, id);
    }
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    const handler = building ? handlers().build : handlers().tool;
    return noStore(await handler(new Request(request.url, { method: 'POST', headers, body: text, signal: request.signal })));
  }

  async function GET(request: Request): Promise<Response> {
    return noStore(await handlers().tool(request));
  }

  return { GET, POST };
}
