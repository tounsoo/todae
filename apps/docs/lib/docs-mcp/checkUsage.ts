import { envelope, type NextCall } from './budget';
import { allPages } from './catalog';
import { listComponentMeta, partsOf, type ComponentMeta } from './meta';
import { catalogTokens } from './tokens';
import { SOURCE, closeNames, normalizeSlug } from './units';

export const MAX_SNIPPET_CHARS = 50_000;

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

export type UsageSeverity = 'error' | 'warning';

export type UsageIssue = {
  severity: UsageSeverity;
  rule: string;
  source: 'code' | 'css';
  line: number;
  message: string;
  fix: string;
  docs?: string;
};

export type CheckUsageInput = {
  code?: string;
  css?: string;
};

type SchemaIndex = {
  namespaces: Map<string, string[]>;
  partsByName: Map<string, ComponentMeta>;
  allExports: Set<string>;
  allExportNames: string[];
  recipesBySlug: Map<string, string>;
};

let cachedSchema: SchemaIndex | null = null;
let cachedCssVars: { set: Set<string>; list: string[] } | null = null;

function schemaIndex(): SchemaIndex {
  if (cachedSchema) return cachedSchema;
  const namespaces = new Map<string, string[]>();
  const partsByName = new Map<string, ComponentMeta>();
  const allExports = new Set<string>(EXTRA_VALUE_EXPORTS);

  for (const row of listComponentMeta()) {
    partsByName.set(row.name, row);
    const dot = row.name.indexOf('.');
    if (dot > 0) {
      const ns = row.name.slice(0, dot);
      allExports.add(ns);
      const list = namespaces.get(ns) ?? [];
      list.push(row.name);
      namespaces.set(ns, list);
    } else {
      allExports.add(row.name);
    }
  }

  const recipesBySlug = new Map<string, string>();
  for (const page of allPages()) {
    if (page.locale !== 'en' || !page.slug.startsWith('recipes/')) continue;
    const slug = page.slug.slice('recipes/'.length);
    if (slug.includes('/')) continue;
    recipesBySlug.set(slug, page.slug);
    recipesBySlug.set(slug.replaceAll('-', ''), page.slug);
  }

  cachedSchema = {
    namespaces,
    partsByName,
    allExports,
    allExportNames: [...allExports].sort(),
    recipesBySlug,
  };
  return cachedSchema;
}

function cssVarIndex(): { set: Set<string>; list: string[] } {
  if (cachedCssVars) return cachedCssVars;
  const set = new Set<string>();
  for (const token of catalogTokens()) set.add(token.cssVar);
  cachedCssVars = { set, list: [...set].sort() };
  return cachedCssVars;
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function maskRange(chars: string[], start: number, end: number): void {
  for (let i = start; i < end; i += 1) {
    if (chars[i] !== '\n') chars[i] = ' ';
  }
}

function stripJsComments(source: string): string {
  const chars = [...source];
  let i = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i]!;
    const next = source[i + 1];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      const start = i;
      while (i < source.length && source[i] !== '\n') i += 1;
      maskRange(chars, start, i);
      continue;
    }
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i = Math.min(source.length, i + 2);
      maskRange(chars, start, i);
      continue;
    }
    i += 1;
  }
  return chars.join('');
}

function stripJsCommentsAndStrings(source: string): string {
  const noComments = stripJsComments(source);
  const chars = [...noComments];
  let i = 0;
  let inTag = false;
  let braceDepth = 0;
  while (i < noComments.length) {
    const ch = noComments[i]!;
    if (ch === '<' && /[A-Za-z/>]/.test(noComments[i + 1] ?? '')) {
      inTag = true;
      i += 1;
      continue;
    }
    if (inTag) {
      if (ch === '{') braceDepth += 1;
      else if (ch === '}' && braceDepth > 0) braceDepth -= 1;
      else if (ch === '>' && braceDepth === 0) inTag = false;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const start = i + 1;
      i += 1;
      while (i < noComments.length) {
        if (noComments[i] === '\\') {
          i += 2;
          continue;
        }
        if (noComments[i] === quote) break;
        i += 1;
      }
      maskRange(chars, start, i);
      i += 1;
      continue;
    }
    i += 1;
  }
  return chars.join('');
}

function stripCssComments(source: string): string {
  const chars = [...source];
  let i = 0;
  while (i < source.length) {
    if (source[i] === '/' && source[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i = Math.min(source.length, i + 2);
      maskRange(chars, start, i);
      continue;
    }
    i += 1;
  }
  return chars.join('');
}

function parseTagEnd(source: string, openIndex: number): { end: number; selfClosing: boolean } | null {
  let i = openIndex + 1;
  let braceDepth = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i]!;
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === '}' && braceDepth > 0) {
      braceDepth -= 1;
      i += 1;
      continue;
    }
    if (ch === '>' && braceDepth === 0) {
      let prev = i - 1;
      while (prev > openIndex && /\s/.test(source[prev]!)) prev -= 1;
      return { end: i, selfClosing: source[prev] === '/' };
    }
    i += 1;
  }
  return null;
}

type JsxAttr = { name: string; rawValue: string | null };

function parseAttributes(attrSource: string): { attrs: JsxAttr[]; hasSpread: boolean } {
  const attrs: JsxAttr[] = [];
  let hasSpread = false;
  let i = 0;
  while (i < attrSource.length) {
    while (i < attrSource.length && /[\s/]/.test(attrSource[i]!)) i += 1;
    if (i >= attrSource.length) break;
    if (attrSource[i] === '{') {
      const start = i;
      let depth = 0;
      let quote: string | null = null;
      while (i < attrSource.length) {
        const ch = attrSource[i]!;
        if (quote) {
          if (ch === '\\') {
            i += 2;
            continue;
          }
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'" || ch === '`') {
          quote = ch;
        } else if (ch === '{') {
          depth += 1;
        } else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            i += 1;
            break;
          }
        }
        i += 1;
      }
      if (attrSource.slice(start + 1, i - 1).trimStart().startsWith('...')) hasSpread = true;
      continue;
    }
    const nameMatch = attrSource.slice(i).match(/^([A-Za-z_$][\w$-]*)/);
    if (!nameMatch) {
      i += 1;
      continue;
    }
    const name = nameMatch[1]!;
    i += name.length;
    while (i < attrSource.length && /\s/.test(attrSource[i]!)) i += 1;
    if (attrSource[i] !== '=') {
      attrs.push({ name, rawValue: null });
      continue;
    }
    i += 1;
    while (i < attrSource.length && /\s/.test(attrSource[i]!)) i += 1;
    const ch = attrSource[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i + 1;
      i += 1;
      while (i < attrSource.length && attrSource[i] !== quote) {
        if (attrSource[i] === '\\') i += 2;
        else i += 1;
      }
      attrs.push({ name, rawValue: attrSource.slice(start, i) });
      i += 1;
      continue;
    }
    if (ch === '{') {
      const start = i + 1;
      let depth = 0;
      let quote: string | null = null;
      while (i < attrSource.length) {
        const c = attrSource[i]!;
        if (quote) {
          if (c === '\\') {
            i += 2;
            continue;
          }
          if (c === quote) quote = null;
        } else if (c === '"' || c === "'" || c === '`') {
          quote = c;
        } else if (c === '{') {
          depth += 1;
        } else if (c === '}') {
          depth -= 1;
          if (depth === 0) break;
        }
        i += 1;
      }
      attrs.push({ name, rawValue: attrSource.slice(start, i).trim() });
      i += 1;
      continue;
    }
    attrs.push({ name, rawValue: null });
  }
  return { attrs, hasSpread };
}

function recipeSlugFor(name: string, index: SchemaIndex): string | null {
  const dashed = normalizeSlug(name.replace(/([a-z0-9])([A-Z])/g, '$1-$2'));
  return index.recipesBySlug.get(dashed) ?? index.recipesBySlug.get(name.toLowerCase()) ?? null;
}

const NON_COMPONENT_SUBPATHS = /^(?:strings\/|test-setup$|tokens-builder$)/;

function checkImports(noComments: string, index: SchemaIndex, issues: UsageIssue[]): {
  importedMap: Map<string, string>;
  hasTodaeImport: boolean;
} {
  const importedMap = new Map<string, string>();
  let hasTodaeImport = false;
  const importRe = /\bimport\s+(type\s+)?\{([^}]*)\}\s+from\s+['"]@tounsoo\/todae(?:\/([^'"]*))?['"]/g;

  for (const match of noComments.matchAll(importRe)) {
    const subpath = match[3];
    if (subpath && NON_COMPONENT_SUBPATHS.test(subpath)) continue;
    hasTodaeImport = true;
    if (match[1]) continue;
    const specList = match[2] ?? '';
    const line = lineAt(noComments, match.index ?? 0);
    for (const rawSpec of specList.split(',')) {
      const spec = rawSpec.trim();
      if (!spec || spec.startsWith('type ')) continue;
      const asMatch = spec.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      const imported = asMatch ? asMatch[1]! : spec;
      const local = asMatch ? asMatch[2]! : spec;
      if (index.allExports.has(imported)) {
        importedMap.set(local, imported);
        continue;
      }
      const recipe = recipeSlugFor(imported, index);
      if (recipe) {
        issues.push({
          severity: 'error',
          rule: 'unknown-import',
          source: 'code',
          line,
          message: `"${imported}" is a recipe, not an export of @tounsoo/todae.`,
          fix: `Call get_recipe({ name: "${recipe.slice('recipes/'.length)}" }) and copy the recipe into your codebase.`,
          docs: recipe,
        });
        continue;
      }
      const near = closeNames(imported, index.allExportNames, 3);
      issues.push({
        severity: 'error',
        rule: 'unknown-import',
        source: 'code',
        line,
        message: `"${imported}" is not exported by @tounsoo/todae.`,
        fix: near.length > 0 ? `Did you mean ${near.join(', ')}? Call list_components or search_docs.` : 'Call search_docs or list_components to find the right export.',
      });
    }
  }
  return { importedMap, hasTodaeImport };
}

function unknownPartFix(namespace: string, part: string, index: SchemaIndex): { fix: string; docs?: string } {
  if (namespace === 'Tooltip' && (part === 'Trigger' || part === 'Content')) {
    return {
      fix: 'Tooltip keeps open state in useTooltip(). Spread getTriggerProps() on your trigger and getTooltipProps() on <Tooltip.Root>.',
      docs: 'tooltip',
    };
  }
  if (namespace === 'Popover' && (part === 'Trigger' || part === 'Content')) {
    return {
      fix: 'Popover keeps open state in usePopover(). Spread getTriggerProps() on your trigger and getPopoverProps() on <Popover.Root>.',
      docs: 'popover',
    };
  }
  const realParts = index.namespaces.get(namespace) ?? [];
  if (namespace === 'Field' && part === 'Input') {
    return {
      fix: 'Use <Field.TextInput> (or <Field.NumberInput>, <Field.DateInput>, <Field.Select>, <Field.Textarea>) inside <Field.Root>.',
      docs: 'field',
    };
  }
  const near = closeNames(`${namespace}.${part}`, realParts, 3);
  const candidates = near.length > 0 ? near : realParts.slice(0, 6);
  return {
    fix: candidates.length > 0 ? `Use an existing part of ${namespace}: ${candidates.join(', ')}.` : `Call get_component({ name: "${namespace}" }) to see its parts.`,
  };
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

function checkCode(code: string, index: SchemaIndex, issues: UsageIssue[]): void {
  const noComments = stripJsComments(code);
  const { importedMap, hasTodaeImport } = checkImports(noComments, index, issues);
  const scanSource = stripJsCommentsAndStrings(code);

  const tagRe = /<([A-Z][A-Za-z0-9_$]*)(?:\.([A-Za-z0-9_$]+))?(?=[\s/>])/g;
  for (const match of scanSource.matchAll(tagRe)) {
    const openIndex = match.index ?? 0;
    const rawName = match[1]!;
    const part = match[2];
    const line = lineAt(scanSource, openIndex);
    const canonical = hasTodaeImport ? importedMap.get(rawName) : index.allExports.has(rawName) ? rawName : undefined;
    if (!canonical) continue;

    if (!part) {
      if (index.namespaces.has(canonical)) {
        const parts = index.namespaces.get(canonical) ?? [];
        const root = parts.includes(`${canonical}.Root`) ? `${canonical}.Root` : parts[0]!;
        const rootPart = root.slice(canonical.length + 1);
        const label = rawName === canonical ? `<${rawName}>` : `<${rawName}> (${canonical})`;
        const target = rawName === canonical ? `<${root}>` : `<${rawName}.${rootPart}> (${root})`;
        issues.push({
          severity: 'error',
          rule: 'bare-namespace',
          source: 'code',
          line,
          message: `${label} renders a Todae namespace object instead of a component part.`,
          fix: `Render ${target} instead of <${rawName}>.`,
        });
      }
      continue;
    }

    const fullName = `${canonical}.${part}`;
    const meta = index.partsByName.get(fullName);
    if (!meta) {
      if (index.namespaces.has(canonical)) {
        const hint = unknownPartFix(canonical, part, index);
        issues.push({
          severity: 'error',
          rule: 'unknown-part',
          source: 'code',
          line,
          message: `<${fullName}> does not exist in @tounsoo/todae.`,
          fix: hint.fix,
          ...(hint.docs ? { docs: hint.docs } : {}),
        });
      }
      continue;
    }

    const tagBounds = parseTagEnd(scanSource, openIndex);
    if (!tagBounds) continue;
    const attrStart = openIndex + match[0].length;
    const attrSlice = scanSource.slice(attrStart, tagBounds.selfClosing ? tagBounds.end - 1 : tagBounds.end);
    const { attrs, hasSpread } = parseAttributes(attrSlice);
    const declaredProps = new Set(meta.props.map((prop) => prop.name));

    for (const attr of attrs) {
      if (attr.name === 'isDisabled' && !declaredProps.has('isDisabled')) {
        issues.push({
          severity: 'error',
          rule: 'prop-naming',
          source: 'code',
          line,
          message: `<${fullName}> uses "disabled", not "isDisabled".`,
          fix: 'Rename isDisabled to disabled.',
        });
      }
      if ((attr.name === 'isInvalid' || attr.name === 'error') && !declaredProps.has(attr.name) && declaredProps.has('invalid')) {
        issues.push({
          severity: 'error',
          rule: 'prop-naming',
          source: 'code',
          line,
          message: `<${fullName}> uses "invalid", not "${attr.name}".`,
          fix: `Rename ${attr.name} to invalid.`,
        });
      }
      if (fullName === 'Field.TextInput' && attr.name === 'type' && attr.rawValue === 'number') {
        issues.push({
          severity: 'error',
          rule: 'field-number-type',
          source: 'code',
          line,
          message: '<Field.TextInput type="number"> is not the numeric input pattern in Todae.',
          fix: 'Use <Field.NumberInput> inside <Field.Root> instead of <Field.TextInput type="number">.',
          docs: 'field/number-input',
        });
      }
      if ((fullName === 'Field.TextInput' || fullName === 'Field.ValueInput') && attr.name === 'type' && attr.rawValue === 'hidden') {
        issues.push({
          severity: 'error',
          rule: 'field-hidden-type',
          source: 'code',
          line,
          message: `<${fullName} type="hidden"> is skipped by native form validation.`,
          fix: 'Remove type="hidden" (Field.ValueInput handles hidden validated form state without type="hidden").',
        });
      }
      if (fullName === 'Button.Root' && attr.name === 'render' && attr.rawValue) {
        const elementMatch = attr.rawValue.match(/^<\s*([a-z][a-z0-9-]*)\b/);
        if (elementMatch && elementMatch[1] !== 'a' && elementMatch[1] !== 'button') {
          issues.push({
            severity: 'error',
            rule: 'invalid-button-render',
            source: 'code',
            line,
            message: `<Button.Root render={<${elementMatch[1]}>}> cannot carry button semantics on <${elementMatch[1]}>.`,
            fix: 'Pass an <a> or <button> element (or a router link component that renders <a>) to render.',
            docs: 'button',
          });
        }
      }
    }

    if (fullName === 'Button.Root' && !tagBounds.selfClosing && !hasSpread) {
      const hasLabel = attrs.some((attr) => attr.name === 'aria-label' || attr.name === 'aria-labelledby');
      if (!hasLabel) {
        const closeTag = `</${rawName}.${part}>`;
        const closeIndex = scanSource.indexOf(closeTag, tagBounds.end + 1);
        if (closeIndex !== -1 && isIconOnlyButtonBody(scanSource.slice(tagBounds.end + 1, closeIndex), rawName)) {
          issues.push({
            severity: 'warning',
            rule: 'icon-button-label',
            source: 'code',
            line,
            message: 'Icon-only <Button.Root> has no accessible name.',
            fix: 'Add aria-label="..." (which also renders as its tooltip; pass tooltip={false} if pairing with useTooltip).',
            docs: 'button',
          });
        }
      }
    }
  }
}

function closestCssVars(name: string, known: readonly string[]): string[] {
  const prefixMatches = known.filter((candidate) => candidate.startsWith(`${name}-`)).slice(0, 3);
  if (prefixMatches.length > 0) return prefixMatches;
  return closeNames(name, known, 3);
}

function checkCss(css: string, issues: UsageIssue[]): void {
  const clean = stripCssComments(css);
  const { set: knownVars, list: knownVarList } = cssVarIndex();

  const hasTailwindImport = /@import\s+['"]tailwindcss['"]/.test(clean);
  const hasTodaeImport = /@import\s+['"]@tounsoo\/todae\/(?:dist\/)?todae\.css['"]/.test(clean);
  if (hasTailwindImport && hasTodaeImport) {
    const layerOrder = /@layer\s+[^;{]*\btodae\b[^;{]*\butilities\b[^;{]*;/.exec(clean);
    const firstImport = /@import\s+['"](?:tailwindcss|@tounsoo\/todae\/(?:dist\/)?todae\.css)['"]/.exec(clean);
    if (!layerOrder || (firstImport && layerOrder.index > firstImport.index)) {
      issues.push({
        severity: 'warning',
        rule: 'tailwind-layer-order',
        source: 'css',
        line: lineAt(clean, firstImport?.index ?? 0),
        message: 'Tailwind CSS and @tounsoo/todae/todae.css are imported without a preceding @layer order.',
        fix: 'Put `@layer theme, base, todae, components, utilities;` before the @import statements.',
        docs: 'guides/css-layers',
      });
    }
  }

  for (const match of clean.matchAll(/@theme(?!\s+inline\b)\s*\{/g)) {
    const start = match.index ?? 0;
    const close = clean.indexOf('}', start + match[0].length);
    const block = close === -1 ? clean.slice(start) : clean.slice(start, close);
    if (/var\(\s*--todae-/.test(block)) {
      issues.push({
        severity: 'error',
        rule: 'tailwind-theme-inline',
        source: 'css',
        line: lineAt(clean, start),
        message: '@theme without inline evaluates var(--todae-*) on :root and breaks data-appearance, data-density and ThemeProvider switching.',
        fix: 'Use `@theme inline { ... }` or import `@tounsoo/todae/tailwind.css`.',
        docs: 'guides/css-layers',
      });
    }
  }

  const seenUnknown = new Set<string>();
  for (const match of clean.matchAll(/--todae-[a-z0-9-]+/g)) {
    const name = match[0];
    if (knownVars.has(name) || seenUnknown.has(name)) continue;
    seenUnknown.add(name);
    const near = closestCssVars(name, knownVarList);
    issues.push({
      severity: 'warning',
      rule: 'unknown-token-var',
      source: 'css',
      line: lineAt(clean, match.index ?? 0),
      message: `"${name}" is not in Todae's built-in token catalog (ignore if declared by your company resolver).`,
      fix: near.length > 0 ? `Did you mean ${near.join(', ')}?` : 'Call list_tokens or search_docs to find the token CSS variable.',
      docs: 'tokens',
    });
  }
}

function nextCallsFor(issues: readonly UsageIssue[]): NextCall[] {
  const calls: NextCall[] = [];
  const seen = new Set<string>();
  const add = (call: NextCall) => {
    const key = `${call.tool}:${JSON.stringify(call.arguments)}`;
    if (seen.has(key) || calls.length >= 3) return;
    seen.add(key);
    calls.push(call);
  };

  for (const issue of issues) {
    if (issue.docs?.startsWith('recipes/')) {
      add({
        tool: 'get_recipe',
        arguments: { name: issue.docs.slice('recipes/'.length) },
        why: 'Read the recipe that matches this non-export name.',
      });
    } else if (issue.docs === 'guides/css-layers') {
      add({
        tool: 'get_guide',
        arguments: { topic: 'css-layers' },
        why: 'Read the Tailwind CSS layer order and @theme inline guide.',
      });
    } else if (issue.docs === 'tokens') {
      const prefix = issue.message.match(/"--todae-([a-z0-9]+)/)?.[1];
      add({
        tool: 'list_tokens',
        arguments: prefix ? { prefix } : {},
        why: 'Inspect built-in Todae token CSS variable names.',
      });
    } else if (issue.docs) {
      add({
        tool: 'get_docs_page',
        arguments: { name: issue.docs },
        why: `Read the ${issue.docs} docs for the recommended pattern.`,
      });
    } else if (issue.rule === 'bare-namespace' || issue.rule === 'unknown-part') {
      const partName =
        issue.message.match(/<[A-Z][A-Za-z0-9_$]*>\s+\(([A-Z][A-Za-z0-9_$]*)\)/)?.[1] ??
        issue.message.match(/<([A-Z][A-Za-z0-9_$]*)/)?.[1];
      if (partName && partsOf(partName).length > 0) {
        add({
          tool: 'get_component',
          arguments: { name: partName },
          why: `Inspect the real parts and props of ${partName}.`,
        });
      }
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
  const issues: UsageIssue[] = [];
  if (code) checkCode(code, index, issues);
  if (css) checkCss(css, issues);

  const errors = issues.filter((issue) => issue.severity === 'error').length;
  const warnings = issues.length - errors;

  return envelope(
    {
      ok: errors === 0,
      errors,
      warnings,
      issues,
      source: SOURCE,
    },
    'usage-check',
    nextCallsFor(issues),
  );
}
