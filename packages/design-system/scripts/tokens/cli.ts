import { appendFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { removalFailure } from './api.ts';
import { checkTokenApi, defaultApprovalHint } from './api-check.ts';
import { buildCompanyTokens } from './build.ts';
import { reportTokenConsumers } from './consumers-report.ts';
import { writeOrCheck } from './io.ts';
import { fail } from './shared.ts';

const TOP_USAGE = `Usage: todae-tokens <command> [options]

Commands:
  build      Build a company token package layered on Todae's tokens
  api-check  Check git history for removed or retyped public tokens
  consumers  Report files that read tokens changed between two commits

Run \`todae-tokens <command> --help\` for options.
`;

const BUILD_USAGE = `Usage: todae-tokens build --resolver <file> [options]

Builds a company token package layered on Todae's tokens.

Options:
  --resolver <file>  Company DTCG 2025.10 resolver (required)
  --css <file>       CSS output, layered after Todae's (default: todae-theme.css)
  --catalog <file>   Merged token catalog (default: tokens.catalog.json)
  --types <file>     ThemeProvider overrideTypes module (default: todae-theme.types.ts)
  --api <file>       Optional public token API snapshot output (path + type only)
  --tailwind <file>  Optional Tailwind CSS v4 @theme inline output
  --figma <file>     Optional Figma Variables JSON output (collections, modes, aliases)
  --base <dir>       Todae tokens directory (default: the installed package's)
  --scope <selector> Apply the theme only inside elements that match the
                     selector, such as ".brand-acme", instead of the whole page
  --check            Fail if the outputs are missing or out of date instead of writing
`;

const API_CHECK_USAGE = `Usage: todae-tokens api-check [options]

Checks every first-parent commit from --base to --head for removed or retyped
public tokens, including a token that a later commit puts back.

Options:
  --snapshot <file>   Committed tokens.catalog.json or api.json (default: tokens.catalog.json)
  --approvals <file>  Optional JSON file listing approved removals with notes
  --base <ref>        Base git ref (default: origin/main)
  --head <ref>        Head git ref (default: HEAD)
`;

const CONSUMERS_USAGE = `Usage: todae-tokens consumers [options]

Compares a committed token catalog between --base and --head and prints a
Markdown report of the components and files that read changed or removed tokens.

Options:
  --catalog <file>     Committed token catalog JSON (default: tokens.catalog.json)
  --source <dir>       Directory to scan for CSS/TS/TSX consumers (repeatable; default: .)
  --components <dir>   Directory whose direct *.module.css / *.tsx files group as components
  --base <ref>         Base git ref (default: origin/main)
  --head <ref>         Head git ref (default: HEAD)
  --summary <file>     Append the Markdown report to this file (e.g. $GITHUB_STEP_SUMMARY)
  --fail-on-removed    Exit non-zero when a removed token is still read in --head
`;

async function runBuild(argv: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      resolver: { type: 'string' },
      css: { type: 'string', default: 'todae-theme.css' },
      catalog: { type: 'string', default: 'tokens.catalog.json' },
      types: { type: 'string', default: 'todae-theme.types.ts' },
      api: { type: 'string' },
      tailwind: { type: 'string' },
      figma: { type: 'string' },
      base: { type: 'string' },
      scope: { type: 'string' },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(BUILD_USAGE);
    return;
  }
  if (positionals.length !== 0 || !values.resolver) fail(BUILD_USAGE);
  const result = await buildCompanyTokens({
    resolver: values.resolver,
    ...(values.base ? { base: resolve(values.base) } : {}),
    ...(values.scope === undefined ? {} : { scope: values.scope }),
    ...(values.tailwind ? { tailwind: true } : {}),
    ...(values.figma ? { figma: true } : {}),
  });
  const outputs: [string, string][] = [
    [resolve(values.css), result.css],
    [resolve(values.catalog), result.json],
    [resolve(values.types), result.overrideTypes],
    ...(values.api ? [[resolve(values.api), result.api] as [string, string]] : []),
    ...(values.tailwind && result.tailwind !== undefined ? [[resolve(values.tailwind), result.tailwind] as [string, string]] : []),
    ...(values.figma && result.figma !== undefined ? [[resolve(values.figma), result.figma] as [string, string]] : []),
  ];
  await writeOrCheck(outputs, values.check, 'todae-tokens --check');
  if (!values.check) process.stdout.write(`Wrote ${outputs.map(([file]) => relative(process.cwd(), file)).join(', ')}\n`);
}

function runApiCheck(argv: string[]): void {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      snapshot: { type: 'string', default: 'tokens.catalog.json' },
      approvals: { type: 'string' },
      base: { type: 'string' },
      head: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(API_CHECK_USAGE);
    return;
  }
  if (positionals.length !== 0) fail(API_CHECK_USAGE);
  const result = checkTokenApi({
    snapshot: values.snapshot,
    ...(values.approvals ? { approvals: values.approvals } : {}),
    ...(values.base ? { base: values.base } : {}),
    ...(values.head ? { head: values.head } : {}),
  });
  if (result.breaks.length > 0) fail(removalFailure(result.breaks, { hint: defaultApprovalHint(values.approvals) }));
  process.stdout.write('Public token API has no removals or renames.\n');
}

function runConsumers(argv: string[]): void {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      catalog: { type: 'string', default: 'tokens.catalog.json' },
      source: { type: 'string', multiple: true },
      components: { type: 'string' },
      base: { type: 'string' },
      head: { type: 'string' },
      summary: { type: 'string' },
      'fail-on-removed': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(CONSUMERS_USAGE);
    return;
  }
  if (positionals.length !== 0) fail(CONSUMERS_USAGE);
  const result = reportTokenConsumers({
    catalog: values.catalog,
    ...(values.source && values.source.length > 0 ? { sources: values.source } : {}),
    ...(values.components ? { componentsDir: values.components } : {}),
    ...(values.base ? { base: values.base } : {}),
    ...(values.head ? { head: values.head } : {}),
  });
  const body = result.markdown.endsWith('\n') ? result.markdown : `${result.markdown}\n`;
  process.stdout.write(body);
  if (values.summary) appendFileSync(values.summary, body);
  if (values['fail-on-removed'] && result.report.stillRead.length > 0) {
    const lines = result.report.stillRead.map((hit) => `- ${hit.path} (${hit.cssVar}) read in ${hit.component ?? hit.file}`);
    fail(['Removed tokens are still read:', ...lines].join('\n'));
  }
}

export async function cli(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  if (command === '--help' || command === '-h') {
    process.stdout.write(TOP_USAGE);
    return;
  }
  if (command === 'build') {
    await runBuild(rest);
    return;
  }
  if (command === 'api-check') {
    runApiCheck(rest);
    return;
  }
  if (command === 'consumers') {
    runConsumers(rest);
    return;
  }
  fail(TOP_USAGE);
}
