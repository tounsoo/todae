import pkg from '@tounsoo/todae/package.json';
import { envelope, fitSlice, type NextCall } from './budget';
import { allPages } from './catalog';
import {
  lineAt,
  returnedIntrinsicTag,
  scanJsxTags,
  stripCssComments,
  stripJsComments,
  type ParsedAttr,
  type ScannedJsxTag,
} from './check-usage-scan';
import { listComponentMeta, partsOf, type ComponentMeta } from './meta';
import { catalogTokens } from './tokens';
import { SOURCE, closeNames } from './units';

export const MAX_SNIPPET_CHARS = 50_000;

export type UsageSeverity = 'error' | 'warning';

export type UsageRule =
  | 'unknown-import'
  | 'bare-namespace'
  | 'nested-namespace'
  | 'unknown-part'
  | 'prop-naming'
  | 'invalid-prop-value'
  | 'field-number-type'
  | 'field-hidden-type'
  | 'field-role-button'
  | 'invalid-button-render'
  | 'icon-button-label'
  | 'unknown-token-var'
  | 'tailwind-theme-inline'
  | 'tailwind-layer-order';

export type UsageIssue = {
  severity: UsageSeverity;
  rule: UsageRule;
  source: 'code' | 'css';
  line: number;
  message: string;
  fix: string;
  docs?: string;
};

type NextHint =
  | { kind: 'recipe'; slug: string }
  | { kind: 'guide'; topic: 'css-layers' | 'composition' }
  | { kind: 'tokens'; prefix?: string }
  | { kind: 'docs'; slug: string }
  | { kind: 'component'; name: string };

type RecordedIssue = {
  issue: UsageIssue;
  hint?: NextHint;
};

export type CheckUsageInput = {
  code?: string;
  css?: string;
  offset?: number;
};

/**
 * Runtime constant exports from `@tounsoo/todae` that have no entry in
 * `schema/components.json`. Tested against `packages/design-system/src/index.ts`.
 */
export const EXTRA_VALUE_EXPORTS = [
  'CATEGORY_TONES',
  'CHIP_COMMIT_KEYS',
  'COMPONENT_OVERRIDE_KEYS',
  'DEFAULT_STRINGS',
  'RAW_OVERRIDE_KEYS',
  'SEMANTIC_OVERRIDE_KEYS',
  'SHEET_NARROW_WIDTH',
  'THEME_OVERRIDE_KEYS',
  'THEME_OVERRIDE_TYPE_NAMES',
] as const;

/** Extra helper exports re-exported alongside the component on specific server subpaths. */
const SERVER_SUBPATH_EXTRA_EXPORTS: Readonly<Record<string, readonly string[]>> = {
  badge: ['categoryTone', 'CATEGORY_TONES'],
  pagination: ['paginationRange'],
};

/** Non-component JS subpaths that do not export components from the main barrel. */
const UTILITY_SUBPATHS = new Set(['test-setup', 'tokens-builder']);

/** Props whose string-literal union can be extended by a company's module augmentation (`declare module '@tounsoo/todae'`). */
const EXTENSIBLE_ENUM_PROPS = new Set([
  'Button.Root.variant',
  'DensityProvider.density',
  'MotionProvider.motion',
  'Text.Root.variant',
  'Toast.Action.variant',
]);

/** Anchor custom properties declared by Todae's own stylesheets outside `tokens.json`. */
const EXTRA_CSS_VARS = ['--todae-popover-anchor', '--todae-tooltip-anchor'] as const;

const STRING_UNION_RE = /^"[^"]+"(?:\s*\|\s*"[^"]+")*$/;

const FIELD_TYPED_INPUT_SUGGESTIONS: Readonly<Record<string, { part: string; docs: string }>> = {
  date: { part: 'Field.DateInput', docs: 'field/date-input' },
  time: { part: 'Field.TimeInput', docs: 'field/time-input' },
  'datetime-local': { part: 'Field.DateTimeInput', docs: 'field/date-time-input' },
};

const BUTTON_RENDER_PARTS = new Set(['Button.Root', 'Toast.Action']);

type SchemaIndex = {
  namespaces: Map<string, string[]>;
  partsByName: Map<string, ComponentMeta>;
  closedEnums: Map<string, Map<string, readonly string[]>>;
  allExports: Set<string>;
  allExportNames: string[];
  serverSubpaths: Map<string, readonly string[]>;
  localeSubpaths: Map<string, string>;
  exportToSubpath: Map<string, string>;
  recipeByNormalized: Map<string, string>;
};

let cachedSchema: SchemaIndex | null = null;
let cachedCssVars: { set: Set<string>; list: string[] } | null = null;

function slugToPascal(slug: string): string {
  return slug
    .split('-')
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : ''))
    .join('');
}

function readPackageSubpaths(): {
  serverSubpaths: Map<string, readonly string[]>;
  localeSubpaths: Map<string, string>;
} {
  const serverSubpaths = new Map<string, readonly string[]>();
  const localeSubpaths = new Map<string, string>();
  const exportsField = (pkg as { exports?: Record<string, unknown> }).exports ?? {};

  for (const [key, target] of Object.entries(exportsField)) {
    if (!key.startsWith('./')) continue;
    const subpath = key.slice(2);
    const typesTarget = typeof target === 'object' && target !== null ? (target as { types?: string }).types : undefined;

    if (typeof typesTarget === 'string' && typesTarget.startsWith('./dist/server/')) {
      const componentName = slugToPascal(subpath);
      const extras = SERVER_SUBPATH_EXTRA_EXPORTS[subpath] ?? [];
      serverSubpaths.set(subpath, [componentName, ...extras]);
    } else if (subpath.startsWith('strings/')) {
      const locale = subpath.slice('strings/'.length);
      if (locale) localeSubpaths.set(subpath, locale);
    }
  }
  return { serverSubpaths, localeSubpaths };
}

function parseClosedStringUnion(typeText: string): string[] | null {
  const trimmed = typeText.trim();
  if (!STRING_UNION_RE.test(trimmed)) return null;
  return [...trimmed.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
}

function schemaIndex(): SchemaIndex {
  if (cachedSchema) return cachedSchema;
  const namespaces = new Map<string, string[]>();
  const partsByName = new Map<string, ComponentMeta>();
  const closedEnums = new Map<string, Map<string, readonly string[]>>();
  const allExports = new Set<string>(EXTRA_VALUE_EXPORTS);

  for (const item of listComponentMeta()) {
    partsByName.set(item.name, item);
    const dot = item.name.indexOf('.');
    if (dot > 0) {
      const ns = item.name.slice(0, dot);
      allExports.add(ns);
      const list = namespaces.get(ns) ?? [];
      list.push(item.name);
      namespaces.set(ns, list);
    } else {
      allExports.add(item.name);
    }

    const partEnums = new Map<string, readonly string[]>();
    for (const prop of item.props) {
      if (EXTENSIBLE_ENUM_PROPS.has(`${item.name}.${prop.name}`)) continue;
      const values = parseClosedStringUnion(prop.type);
      if (values) partEnums.set(prop.name, values);
    }
    if (partEnums.size > 0) closedEnums.set(item.name, partEnums);
  }

  const { serverSubpaths, localeSubpaths } = readPackageSubpaths();
  const exportToSubpath = new Map<string, string>();
  for (const [subpath, exports] of serverSubpaths) {
    for (const name of exports) {
      if (!exportToSubpath.has(name)) exportToSubpath.set(name, subpath);
    }
  }

  const recipeByNormalized = new Map<string, string>();
  for (const page of allPages()) {
    if (!page.slug.startsWith('recipes/')) continue;
    const raw = page.slug.slice('recipes/'.length);
    recipeByNormalized.set(raw.replaceAll('-', '').toLowerCase(), page.slug);
    recipeByNormalized.set(page.title.replace(/[^a-z0-9]/gi, '').toLowerCase(), page.slug);
  }

  cachedSchema = {
    namespaces,
    partsByName,
    closedEnums,
    allExports,
    allExportNames: [...allExports].sort(),
    serverSubpaths,
    localeSubpaths,
    exportToSubpath,
    recipeByNormalized,
  };
  return cachedSchema;
}

function cssVarIndex(): { set: Set<string>; list: string[] } {
  if (cachedCssVars) return cachedCssVars;
  const set = new Set<string>(EXTRA_CSS_VARS);
  for (const row of catalogTokens()) {
    set.add(row.cssVar);
    if (row.entry.kind === 'modifier' && row.entry.name === 'buttonVariant' && row.entry.context) {
      const prefix = `button.${row.entry.context}.`;
      if (row.path.startsWith(prefix)) {
        set.add(`--todae-button-${row.path.slice(prefix.length).replaceAll('.', '-')}`);
      }
    }
    if (row.path.startsWith('button.base.')) {
      set.add(`--todae-button-${row.path.slice('button.base.'.length).replaceAll('.', '-')}`);
    }
  }
  cachedCssVars = { set, list: [...set].sort() };
  return cachedCssVars;
}

function recipeSlugFor(name: string, index: SchemaIndex): string | undefined {
  const normalized = name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return index.recipeByNormalized.get(normalized);
}

function checkImports(noComments: string, index: SchemaIndex, recorded: RecordedIssue[]): {
  importedMap: Map<string, string>;
  hasTodaeValueImport: boolean;
} {
  const importedMap = new Map<string, string>();
  let hasTodaeValueImport = false;
  const validSubpaths = [...index.serverSubpaths.keys(), ...index.localeSubpaths.keys()];

  // Catch invalid default imports (`import Button from '@tounsoo/todae'`).
  const defaultImportRe = /\bimport\s+(type\s+)?([A-Za-z_$][\w$]*)(?:\s*,\s*\{[^}]*\})?\s+from\s+['"]@tounsoo\/todae(?:\/([^'"]*))?['"]/g;
  for (const match of noComments.matchAll(defaultImportRe)) {
    if (match[1]) continue;
    const subpath = match[3];
    if (subpath && (UTILITY_SUBPATHS.has(subpath) || subpath.endsWith('.json'))) continue;
    const local = match[2]!;
    const pkgPath = subpath ? `@tounsoo/todae/${subpath}` : '@tounsoo/todae';
    recorded.push({
      issue: {
        severity: 'error',
        rule: 'unknown-import',
        source: 'code',
        line: lineAt(noComments, match.index ?? 0),
        message: `"${pkgPath}" has no default export (found default import "${local}").`,
        fix: `Use a named import such as \`import { ${local} } from '${pkgPath}'\`.`,
        docs: 'guides/get-started',
      },
      hint: { kind: 'docs', slug: 'guides/get-started' },
    });
  }

  const namedImportRe = /\bimport\s+(type\s+)?(?:[A-Za-z_$][\w$]*\s*,\s*)?\{([^}]*)\}\s+from\s+['"]@tounsoo\/todae(?:\/([^'"]*))?['"]/g;
  for (const match of noComments.matchAll(namedImportRe)) {
    if (match[1]) continue;
    const subpath = match[3];
    if (subpath && UTILITY_SUBPATHS.has(subpath)) continue;

    const line = lineAt(noComments, match.index ?? 0);
    const localeExport = subpath ? index.localeSubpaths.get(subpath) : undefined;
    const subpathExports = subpath ? index.serverSubpaths.get(subpath) : undefined;

    if (subpath && !subpathExports && !localeExport) {
      const nearSub = closeNames(subpath, validSubpaths, 3);
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'unknown-import',
          source: 'code',
          line,
          message: `"@tounsoo/todae/${subpath}" is not a valid subpath of @tounsoo/todae.`,
          fix:
            nearSub.length > 0
              ? `Import from "@tounsoo/todae" or a valid subpath such as ${nearSub.map((s) => `"@tounsoo/todae/${s}"`).join(', ')}.`
              : 'Import components from "@tounsoo/todae" (or a documented server/locale subpath).',
          docs: 'guides/get-started',
        },
        hint: { kind: 'docs', slug: 'guides/get-started' },
      });
      continue;
    }

    const specList = match[2] ?? '';
    for (const rawSpec of specList.split(',')) {
      const spec = rawSpec.trim();
      if (!spec || spec.startsWith('type ')) continue;
      const asMatch = spec.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      const imported = asMatch ? asMatch[1]! : spec;
      const local = asMatch ? asMatch[2]! : spec;

      if (localeExport) {
        if (imported !== localeExport) {
          recorded.push({
            issue: {
              severity: 'error',
              rule: 'unknown-import',
              source: 'code',
              line,
              message: `"${imported}" is not exported by "@tounsoo/todae/${subpath}".`,
              fix: `Import \`{ ${localeExport} }\` from "@tounsoo/todae/${subpath}".`,
              docs: 'utilities/strings-provider',
            },
            hint: { kind: 'docs', slug: 'utilities/strings-provider' },
          });
        }
        continue;
      }

      hasTodaeValueImport = true;

      if (subpathExports) {
        if (subpathExports.includes(imported)) {
          importedMap.set(local, imported);
          continue;
        }
        if (index.allExports.has(imported)) {
          const ownSubpath = index.exportToSubpath.get(imported);
          recorded.push({
            issue: {
              severity: 'error',
              rule: 'unknown-import',
              source: 'code',
              line,
              message: `"${imported}" is not exported by "@tounsoo/todae/${subpath}".`,
              fix: ownSubpath
                ? `Import ${imported} from "@tounsoo/todae/${ownSubpath}" or "@tounsoo/todae".`
                : `Import ${imported} from "@tounsoo/todae" (client entry).`,
              docs: 'guides/get-started',
            },
            hint: { kind: 'docs', slug: 'guides/get-started' },
          });
          continue;
        }
      } else if (index.allExports.has(imported)) {
        importedMap.set(local, imported);
        continue;
      }

      const recipe = recipeSlugFor(imported, index);
      if (recipe) {
        const recipeName = recipe.slice('recipes/'.length);
        recorded.push({
          issue: {
            severity: 'error',
            rule: 'unknown-import',
            source: 'code',
            line,
            message: `"${imported}" is a recipe, not an export of @tounsoo/todae.`,
            fix: `Call get_recipe({ name: "${recipeName}" }) and copy the recipe into your codebase.`,
            docs: recipe,
          },
          hint: { kind: 'recipe', slug: recipeName },
        });
        continue;
      }

      const near = closeNames(imported, index.allExportNames, 3);
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'unknown-import',
          source: 'code',
          line,
          message: `"${imported}" is not exported by @tounsoo/todae.`,
          fix: near.length > 0 ? `Did you mean ${near.join(', ')}? Call list_components or search_docs.` : 'Call search_docs or list_components to find the right export.',
        },
      });
    }
  }
  return { importedMap, hasTodaeValueImport };
}

function unknownPartFix(namespace: string, part: string, index: SchemaIndex): { fix: string; docs?: string; hint: NextHint } {
  if (namespace === 'Tooltip' && (part === 'Trigger' || part === 'Content')) {
    return {
      fix: 'Tooltip keeps open state in useTooltip(). Spread getTriggerProps() on your trigger and getTooltipProps() on <Tooltip.Root>.',
      docs: 'tooltip',
      hint: { kind: 'docs', slug: 'tooltip' },
    };
  }
  if (namespace === 'Popover' && (part === 'Trigger' || part === 'Content')) {
    return {
      fix: 'Popover keeps open state in usePopover(). Spread getTriggerProps() on your trigger and getPopoverProps() on <Popover.Root>.',
      docs: 'popover',
      hint: { kind: 'docs', slug: 'popover' },
    };
  }
  if (namespace === 'Field' && part === 'Input') {
    return {
      fix: 'Use <Field.TextInput> (or <Field.NumberInput>, <Field.DateInput>, <Field.Select>, <Field.Textarea>) inside <Field.Root>.',
      docs: 'field',
      hint: { kind: 'docs', slug: 'field' },
    };
  }
  const realParts = index.namespaces.get(namespace) ?? [];
  const near = closeNames(`${namespace}.${part}`, realParts, 3);
  const candidates = near.length > 0 ? near : realParts.slice(0, 6);
  return {
    fix: candidates.length > 0 ? `Use an existing part of ${namespace}: ${candidates.join(', ')}.` : `Call get_component({ name: "${namespace}" }) to see its parts.`,
    hint: { kind: 'component', name: namespace },
  };
}

function checkButtonRender(fullName: string, attr: ParsedAttr, line: number, recorded: RecordedIssue[]): void {
  const docsSlug = fullName === 'Toast.Action' ? 'toast' : 'button';
  if (attr.kind === 'string' || attr.isStaticString) {
    recorded.push({
      issue: {
        severity: 'error',
        rule: 'invalid-button-render',
        source: 'code',
        line,
        message: `${fullName} render expects a function \`(props) => ReactElement\`, not a string.`,
        fix: 'Pass a render function such as `render={(props) => <a {...props} href="..." />}`.',
        docs: docsSlug,
      },
      hint: { kind: 'docs', slug: docsSlug },
    });
    return;
  }

  if (attr.kind !== 'expression' || !attr.rawValue) return;
  let trimmed = attr.rawValue.trim();
  while (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    trimmed = trimmed.slice(1, -1).trim();
  }

  if (/^<\s*[A-Za-z]/.test(trimmed)) {
    recorded.push({
      issue: {
        severity: 'error',
        rule: 'invalid-button-render',
        source: 'code',
        line,
        message: `${fullName} render expects a function \`(props) => ReactElement\`, not a JSX element.`,
        fix: 'Pass a render function such as `render={(props) => <a {...props} href="..." />}`.',
        docs: docsSlug,
      },
      hint: { kind: 'docs', slug: docsSlug },
    });
    return;
  }

  const tag = returnedIntrinsicTag(attr.rawValue);
  if (tag && tag !== 'a' && tag !== 'button') {
    recorded.push({
      issue: {
        severity: 'error',
        rule: 'invalid-button-render',
        source: 'code',
        line,
        message: `<${fullName} render={…}> returning <${tag}> cannot carry button semantics on <${tag}>.`,
        fix: 'Return an <a> or <button> element (or a router link component that renders <a>) from the render function and spread the props argument onto it.',
        docs: docsSlug,
      },
      hint: { kind: 'docs', slug: docsSlug },
    });
  }
}

function isIconOnlyButtonBody(body: string, buttonTagName: string): boolean {
  const trimmed = body.trim();
  if (!trimmed) return false;
  const escaped = buttonTagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const withoutIcons = trimmed
    .replace(new RegExp(`<${escaped}\\.Icon\\b[^>]*>[\\s\\S]*?<\\/${escaped}\\.Icon>`, 'g'), '')
    .replace(new RegExp(`<${escaped}\\.Icon\\b[^>]*\\/>`, 'g'), '')
    .trim();
  return withoutIcons.length === 0;
}

function resolveTagMeta(
  tag: ScannedJsxTag,
  canonical: string,
  index: SchemaIndex,
  recorded: RecordedIssue[],
): { fullName: string; meta: ComponentMeta } | null {
  const rawName = tag.rootName;
  if (tag.parts.length === 0) {
    if (index.namespaces.has(canonical)) {
      const parts = index.namespaces.get(canonical) ?? [];
      const root = parts.includes(`${canonical}.Root`) ? `${canonical}.Root` : parts[0]!;
      const rootPart = root.slice(canonical.length + 1);
      const label = rawName === canonical ? `<${rawName}>` : `<${rawName}> (${canonical})`;
      const target = rawName === canonical ? `<${root}>` : `<${rawName}.${rootPart}> (${root})`;
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'bare-namespace',
          source: 'code',
          line: tag.line,
          message: `${label} renders a Todae namespace object instead of a component part.`,
          fix: `Render ${target} instead of <${rawName}>.`,
        },
        hint: { kind: 'component', name: canonical },
      });
      return null;
    }
    const meta = index.partsByName.get(canonical);
    return meta ? { fullName: canonical, meta } : null;
  }

  if (tag.parts.length > 1) {
    const fullNested = `${canonical}.${tag.parts.join('.')}`;
    recorded.push({
      issue: {
        severity: 'error',
        rule: 'nested-namespace',
        source: 'code',
        line: tag.line,
        message: `<${fullNested}> nests compound namespaces, which Todae never exports.`,
        fix: 'Compose Todae namespaces side by side (for example <Field.Root> alongside <Button.Root>), never nested like <Field.Button.Root>.',
        docs: 'composition',
      },
      hint: { kind: 'guide', topic: 'composition' },
    });
    return null;
  }

  const part = tag.parts[0]!;
  const fullName = `${canonical}.${part}`;
  const meta = index.partsByName.get(fullName);
  if (!meta) {
    if (index.namespaces.has(canonical)) {
      const hint = unknownPartFix(canonical, part, index);
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'unknown-part',
          source: 'code',
          line: tag.line,
          message: `<${fullName}> does not exist in @tounsoo/todae.`,
          fix: hint.fix,
          ...(hint.docs ? { docs: hint.docs } : {}),
        },
        hint: hint.hint,
      });
    }
    return null;
  }
  return { fullName, meta };
}

function checkTagAttributes(
  tag: ScannedJsxTag,
  canonical: string,
  fullName: string,
  meta: ComponentMeta,
  index: SchemaIndex,
  recorded: RecordedIssue[],
): void {
  const declaredProps = new Set(meta.props.map((prop) => prop.name));
  const closedEnums = index.closedEnums.get(fullName);

  for (const attr of tag.attrs) {
    if (attr.name === 'isDisabled' && !declaredProps.has('isDisabled') && declaredProps.has('disabled')) {
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'prop-naming',
          source: 'code',
          line: tag.line,
          message: `<${fullName}> uses "disabled", not "isDisabled".`,
          fix: 'Rename isDisabled to disabled.',
        },
        hint: { kind: 'component', name: canonical },
      });
      continue;
    }

    if ((attr.name === 'isInvalid' || attr.name === 'error') && !declaredProps.has(attr.name) && declaredProps.has('invalid')) {
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'prop-naming',
          source: 'code',
          line: tag.line,
          message: `<${fullName}> uses "invalid", not "${attr.name}".`,
          fix: `Rename ${attr.name} to invalid.`,
        },
        hint: { kind: 'component', name: canonical },
      });
      continue;
    }

    if (fullName === 'Field.Root' && attr.name === 'role' && attr.isStaticString && attr.rawValue === 'button') {
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'field-role-button',
          source: 'code',
          line: tag.line,
          message: '<Field.Root role="button"> puts an interactive button role on the Field shell.',
          fix: 'Field.Root is chrome only (one interactive role per root). Use <Button.Root> as a touch trigger or sibling instead.',
          docs: 'composition',
        },
        hint: { kind: 'guide', topic: 'composition' },
      });
      continue;
    }

    if (fullName === 'Field.TextInput' && attr.name === 'type' && attr.isStaticString && attr.rawValue !== undefined) {
      if (attr.rawValue === 'number') {
        recorded.push({
          issue: {
            severity: 'error',
            rule: 'field-number-type',
            source: 'code',
            line: tag.line,
            message: '<Field.TextInput type="number"> is not the numeric input pattern in Todae.',
            fix: 'Use <Field.NumberInput> inside <Field.Root> instead of <Field.TextInput type="number">.',
            docs: 'field/number-input',
          },
          hint: { kind: 'docs', slug: 'field/number-input' },
        });
        continue;
      }
      if (attr.rawValue === 'hidden') {
        recorded.push({
          issue: {
            severity: 'error',
            rule: 'field-hidden-type',
            source: 'code',
            line: tag.line,
            message: '<Field.TextInput type="hidden"> is skipped by native form validation.',
            fix: 'Remove type="hidden". For a custom non-native control that participates in form validation, render a native <input> with useField().getValueInputProps(options, control).',
            docs: 'utilities/use-field',
          },
          hint: { kind: 'docs', slug: 'utilities/use-field' },
        });
        continue;
      }
      const typedSuggestion = FIELD_TYPED_INPUT_SUGGESTIONS[attr.rawValue];
      if (typedSuggestion) {
        recorded.push({
          issue: {
            severity: 'error',
            rule: 'invalid-prop-value',
            source: 'code',
            line: tag.line,
            message: `<Field.TextInput type="${attr.rawValue}"> is not an allowed type on Field.TextInput.`,
            fix: `Use <${typedSuggestion.part}> inside <Field.Root> instead.`,
            docs: typedSuggestion.docs,
          },
          hint: { kind: 'docs', slug: typedSuggestion.docs },
        });
        continue;
      }
    }

    if (BUTTON_RENDER_PARTS.has(fullName) && attr.name === 'render') {
      checkButtonRender(fullName, attr, tag.line, recorded);
      continue;
    }

    const allowed = closedEnums?.get(attr.name);
    if (allowed && attr.isStaticString && attr.rawValue !== undefined && !allowed.includes(attr.rawValue)) {
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'invalid-prop-value',
          source: 'code',
          line: tag.line,
          message: `<${fullName} ${attr.name}="${attr.rawValue}"> is not a valid value for "${attr.name}".`,
          fix: `Use one of: ${allowed.map((v) => `"${v}"`).join(', ')}.`,
        },
        hint: { kind: 'component', name: canonical },
      });
    }
  }
}

function checkCode(code: string, index: SchemaIndex, recorded: RecordedIssue[]): void {
  const noComments = stripJsComments(code);
  const { importedMap, hasTodaeValueImport } = checkImports(noComments, index, recorded);
  const tags = scanJsxTags(code);

  for (const tag of tags) {
    const rawName = tag.rootName;
    const canonical = hasTodaeValueImport ? importedMap.get(rawName) : index.allExports.has(rawName) ? rawName : undefined;
    if (!canonical) {
      // Catch unimported recipe namespaces like `<Combobox.Root />` or `<DataTable />`.
      if (!hasTodaeValueImport || !importedMap.has(rawName)) {
        const recipe = recipeSlugFor(rawName, index);
        if (recipe) {
          const recipeName = recipe.slice('recipes/'.length);
          const tagLabel = tag.parts.length > 0 ? `<${rawName}.${tag.parts.join('.')}>` : `<${rawName}>`;
          recorded.push({
            issue: {
              severity: 'error',
              rule: 'unknown-import',
              source: 'code',
              line: tag.line,
              message: `${tagLabel} refers to a Todae recipe ("${rawName}"), not a package export.`,
              fix: `Call get_recipe({ name: "${recipeName}" }) and copy the recipe into your codebase.`,
              docs: recipe,
            },
            hint: { kind: 'recipe', slug: recipeName },
          });
        }
      }
      continue;
    }

    const resolved = resolveTagMeta(tag, canonical, index, recorded);
    if (!resolved) continue;

    checkTagAttributes(tag, canonical, resolved.fullName, resolved.meta, index, recorded);

    if (resolved.fullName === 'Button.Root' && !tag.selfClosing && !tag.hasSpread && tag.childrenSource !== undefined) {
      const hasLabel = tag.attrs.some((attr) => attr.name === 'aria-label' || attr.name === 'aria-labelledby');
      if (!hasLabel && isIconOnlyButtonBody(tag.childrenSource, rawName)) {
        recorded.push({
          issue: {
            severity: 'warning',
            rule: 'icon-button-label',
            source: 'code',
            line: tag.line,
            message: 'Icon-only <Button.Root> has no accessible name.',
            fix: 'Add aria-label="..." (which also renders as its tooltip; pass tooltip={false} if pairing with useTooltip).',
            docs: 'button',
          },
          hint: { kind: 'docs', slug: 'button' },
        });
      }
    }
  }
}

function closestCssVars(name: string, known: readonly string[]): string[] {
  const prefixMatches = known.filter((candidate) => candidate.startsWith(`${name}-`)).slice(0, 3);
  if (prefixMatches.length > 0) return prefixMatches;
  return closeNames(name, known, 3);
}

const TAILWIND_IMPORT_RE = /@import\s+(?:url\(\s*)?['"]tailwindcss['"]\s*\)?/;
const TODAE_CSS_IMPORT_RE = /@import\s+(?:url\(\s*)?['"]@tounsoo\/todae\/(?:dist\/)?todae\.css['"]\s*\)?/;
const EITHER_IMPORT_RE = /@import\s+(?:url\(\s*)?['"](?:tailwindcss|@tounsoo\/todae\/(?:dist\/)?todae\.css)['"]\s*\)?/;

function checkCss(css: string, recorded: RecordedIssue[]): void {
  const clean = stripCssComments(css);
  const { set: knownVars, list: knownVarList } = cssVarIndex();

  if (TAILWIND_IMPORT_RE.test(clean) && TODAE_CSS_IMPORT_RE.test(clean)) {
    const layerOrder = /@layer\s+[^;{]*\bbase\b[^;{]*\btodae\b[^;{]*\butilities\b[^;{]*;/.exec(clean);
    const firstImport = EITHER_IMPORT_RE.exec(clean);
    if (!layerOrder || (firstImport && layerOrder.index > firstImport.index)) {
      recorded.push({
        issue: {
          severity: 'warning',
          rule: 'tailwind-layer-order',
          source: 'css',
          line: lineAt(clean, firstImport?.index ?? 0),
          message: 'Tailwind CSS and @tounsoo/todae/todae.css are imported without a preceding @layer order putting base before todae before utilities.',
          fix: 'Put `@layer theme, base, todae, components, utilities;` before the @import statements.',
          docs: 'guides/css-layers',
        },
        hint: { kind: 'guide', topic: 'css-layers' },
      });
    }
  }

  for (const match of clean.matchAll(/@theme\b(?![^{]*\binline\b)[^{]*\{/g)) {
    const start = match.index ?? 0;
    const close = clean.indexOf('}', start + match[0].length);
    const block = close === -1 ? clean.slice(start) : clean.slice(start, close);
    if (/var\(\s*--todae-/.test(block)) {
      recorded.push({
        issue: {
          severity: 'error',
          rule: 'tailwind-theme-inline',
          source: 'css',
          line: lineAt(clean, start),
          message: '@theme without inline evaluates var(--todae-*) on :root and breaks data-appearance, data-density and ThemeProvider switching.',
          fix: 'Use `@theme inline { ... }` or import `@tounsoo/todae/tailwind.css`.',
          docs: 'guides/css-layers',
        },
        hint: { kind: 'guide', topic: 'css-layers' },
      });
    }
  }

  const seenUnknown = new Set<string>();
  for (const match of clean.matchAll(/--todae-[a-z0-9-]+/g)) {
    const name = match[0];
    if (knownVars.has(name) || seenUnknown.has(name)) continue;
    seenUnknown.add(name);
    const near = closestCssVars(name, knownVarList);
    const firstSegment = name.slice('--todae-'.length).split('-')[0];
    recorded.push({
      issue: {
        severity: 'warning',
        rule: 'unknown-token-var',
        source: 'css',
        line: lineAt(clean, match.index ?? 0),
        message: `"${name}" is not in Todae's built-in token catalog (ignore if declared by your company resolver).`,
        fix: near.length > 0 ? `Did you mean ${near.join(', ')}?` : 'Call list_tokens or search_docs to find the token CSS variable.',
        docs: 'tokens',
      },
      hint: { kind: 'tokens', ...(firstSegment ? { prefix: firstSegment } : {}) },
    });
  }
}

function nextCallsFor(recorded: readonly RecordedIssue[], cursor: { offset: number } | null): NextCall[] {
  const calls: NextCall[] = [];
  const seen = new Set<string>();
  const add = (call: NextCall) => {
    const key = `${call.tool}:${JSON.stringify(call.arguments)}`;
    if (seen.has(key) || calls.length >= 3) return;
    seen.add(key);
    calls.push(call);
  };

  if (cursor) {
    add({
      tool: 'check_usage',
      arguments: { offset: cursor.offset },
      why: 'Pass the same code/css with this offset to read the remaining issues.',
    });
  }

  for (const { hint } of recorded) {
    if (!hint) continue;
    if (hint.kind === 'recipe') {
      add({
        tool: 'get_recipe',
        arguments: { name: hint.slug },
        why: 'Read the recipe that matches this non-export name.',
      });
    } else if (hint.kind === 'guide') {
      add({
        tool: 'get_guide',
        arguments: { topic: hint.topic },
        why: `Read the ${hint.topic} guide.`,
      });
    } else if (hint.kind === 'tokens') {
      add({
        tool: 'list_tokens',
        arguments: hint.prefix ? { prefix: hint.prefix } : {},
        why: 'Inspect built-in Todae token CSS variable names.',
      });
    } else if (hint.kind === 'docs') {
      add({
        tool: 'get_docs_page',
        arguments: { name: hint.slug },
        why: `Read the ${hint.slug} docs for the recommended pattern.`,
      });
    } else if (hint.kind === 'component' && partsOf(hint.name).length > 0) {
      add({
        tool: 'get_component',
        arguments: { name: hint.name },
        why: `Inspect the real parts and props of ${hint.name}.`,
      });
    }
  }

  if (calls.length === 0) {
    calls.push({
      tool: 'search_docs',
      arguments: { query: 'composition' },
      why: 'Look up composition rules or examples for the components in use.',
    });
  }
  return calls;
}

export function checkUsage(input: CheckUsageInput) {
  const code = input.code?.trim() ? input.code : undefined;
  const css = input.css?.trim() ? input.css : undefined;
  if (!code && !css) {
    throw new Error('Pass code, css, or both to check_usage.');
  }
  if ((code?.length ?? 0) > MAX_SNIPPET_CHARS || (css?.length ?? 0) > MAX_SNIPPET_CHARS) {
    throw new Error(`Each snippet must be at most ${MAX_SNIPPET_CHARS} characters.`);
  }

  const index = schemaIndex();
  const recorded: RecordedIssue[] = [];
  if (code) checkCode(code, index, recorded);
  if (css) checkCss(css, recorded);

  const errors = recorded.filter((entry) => entry.issue.severity === 'error').length;
  const warnings = recorded.length - errors;
  const start = Math.max(0, Math.trunc(input.offset ?? 0));

  return fitSlice(recorded, start, (slice, cursor) =>
    envelope(
      {
        ok: errors === 0,
        errors,
        warnings,
        total: recorded.length,
        offset: start,
        hasMore: cursor !== null,
        ...(cursor ? { cursor } : {}),
        issues: slice.map((entry) => entry.issue),
        source: SOURCE,
      },
      'usage-check',
      nextCallsFor(slice, cursor),
    ),
  );
}
