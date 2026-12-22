import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type PostcssPosition = {
  line: number;
  column: number;
  offset?: number;
};

type PostcssNode = {
  type: string;
  parent?: PostcssNode;
  source?: {
    input?: { file?: string };
    start?: PostcssPosition;
    end?: PostcssPosition;
  };
  rangeBy?: (opts: { index?: number; endIndex?: number; word?: string }) => {
    start: PostcssPosition;
    end: PostcssPosition;
  };
  root?: () => PostcssNode;
};

type PostcssDecl = PostcssNode & {
  type: 'decl';
  prop: string;
  value: string;
  important?: boolean;
  raws?: { between?: string };
};

type PostcssRule = PostcssNode & {
  type: 'rule';
  selector: string;
  each: (cb: (child: PostcssNode) => void) => void;
};

type PostcssAtRule = PostcssNode & {
  type: 'atrule';
  name: string;
  params: string;
  nodes?: PostcssNode[];
  walkDecls: (cb: (decl: PostcssDecl) => void) => void;
};

type PostcssRoot = PostcssNode & {
  nodes?: PostcssNode[];
  walkDecls: (cb: (decl: PostcssDecl) => void) => void;
  walkRules: (cb: (rule: PostcssRule) => void) => void;
  walkAtRules: (cb: (atRule: PostcssAtRule) => void) => void;
};

type DisabledRange = {
  start: number;
  end?: number;
  rules?: string[];
};

type StylelintResult = {
  warn: (text: string, opts?: Record<string, unknown>) => void;
  stylelint?: {
    disabledRanges?: Record<string, DisabledRange[]>;
    disabledWarnings?: Array<{ rule: string; line: number }>;
    quiet?: boolean;
    ruleSeverities?: Record<string, unknown>;
    customMessages?: Record<string, unknown>;
    customUrls?: Record<string, string>;
    config?: {
      defaultSeverity?: 'error' | 'warning';
      ignoreDisables?: boolean;
    };
    stylelintError?: boolean;
    stylelintWarning?: boolean;
  };
};

type StylelintRuleFn = {
  (primary: unknown, secondary?: Record<string, unknown>): (root: PostcssRoot, result: StylelintResult) => void;
  ruleName: string;
  messages: Record<string, string | ((...args: string[]) => string)>;
};

/** Minimal Stylelint plugin shape with zero runtime dependency on `stylelint`. */
export type TodaeStylelintPlugin = {
  ruleName: string;
  rule: StylelintRuleFn;
};

/** Subset of Todae or company `tokens.catalog.json` rows consumed by `known-token-var`. */
export type TodaeTokenCatalogRow = {
  path?: string;
  cssVar: string;
  entry?: {
    kind?: string;
    name?: string;
    context?: string | null;
  };
};

/** Token catalog JSON object produced by `todae-tokens build --catalog`. */
export type TodaeTokenCatalog = {
  version?: number;
  tokens: readonly TodaeTokenCatalogRow[];
};

/** Allowed file-scoped `outline` value exception for `todae/focus-ring-token`. */
export type TodaeOutlineException = {
  file: string;
  value: string;
};

/** Options for {@link createConfig}. */
export type TodaeStylelintOptions = {
  /** Path to a company `tokens.catalog.json`, a parsed catalog object, or extra `--todae-*` variable names. */
  catalog?: string | TodaeTokenCatalog | readonly string[];
  /** Additional literal values allowed by `todae/no-raw-value` (matched case-insensitively). */
  allowValues?: readonly string[];
  /** File-scoped `outline` exceptions allowed by `todae/focus-ring-token`. */
  outlineExceptions?: readonly TodaeOutlineException[];
};

/** Stylelint configuration object returned by {@link createConfig} and the default export. */
export type TodaeStylelintConfig = {
  plugins: TodaeStylelintPlugin[];
  rules: Record<string, boolean | [boolean, Record<string, unknown>]>;
};

type ValueMode = 'font-size' | 'radius' | 'spacing' | 'line-width' | 'shadow' | 'background' | 'color';

type ValueToken =
  | { type: 'word'; value: string; sourceIndex: number }
  | { type: 'div'; value: string; sourceIndex: number }
  | { type: 'function'; value: string; nodes: ValueToken[]; sourceIndex: number };

const EXTRA_CSS_VARS = ['--todae-popover-anchor', '--todae-tooltip-anchor'] as const;

const COLOR_FNS = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
  'color-mix',
]);

const MATH_FNS = new Set(['calc', 'min', 'max', 'clamp']);

const BORDER_SHORTHANDS = new Set([
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-block',
  'border-block-start',
  'border-block-end',
  'border-inline',
  'border-inline-start',
  'border-inline-end',
  'outline',
  'column-rule',
]);

const NAMED_COLORS = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`
    .split(/\s+/),
);

const SYSTEM_COLORS = new Set(
  `accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext activeborder activecaption appworkspace background buttonhighlight buttonshadow captiontext inactiveborder inactivecaption inactivecaptiontext infobackground infotext menu menutext scrollbar threeddarkshadow threedface threedhighlight threedlightshadow threedshadow window windowframe windowtext`
    .split(/\s+/),
);

const BASE_ALLOWED_VALUES = new Set([
  '0',
  '0px',
  '100%',
  'currentcolor',
  'transparent',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
  'auto',
  'none',
]);

const OUTLINE_RE = /^var\(--todae-(?:focus-ring-width|chip-ring-width)\)\s+solid\s+/;
const OUTLINE_OFFSET_RE =
  /^(?:var\(--todae-(?:focus-ring-offset|chip-ring-offset)\)|calc\(-1\s*\*\s*var\(--todae-focus-ring-width\)\))$/;

const TAILWIND_IMPORT_RE = /^(?:url\(\s*(?:['"]tailwindcss['"]|tailwindcss)\s*\)|['"]tailwindcss['"])(?:\s|$)/i;
const TODAE_CSS_IMPORT_RE =
  /^(?:url\(\s*(?:['"]@tounsoo\/todae\/(?:dist\/)?todae\.css['"]|@tounsoo\/todae\/(?:dist\/)?todae\.css)\s*\)|['"]@tounsoo\/todae\/(?:dist\/)?todae\.css['"])(?:\s|$)/i;

let cachedBuiltinVars: Set<string> | null = null;
const cachedCatalogFiles = new Map<string, { mtimeMs: number; size: number; vars: Set<string> }>();

function findPackageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i += 1) {
    const pkgPath = join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: string };
      if (parsed.name === '@tounsoo/todae') return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('Could not locate @tounsoo/todae package root.');
}

function addCatalogRows(target: Set<string>, rows: readonly TodaeTokenCatalogRow[]): void {
  const aliasRoots = new Set<string>(['button']);
  for (const row of rows) {
    if (typeof row.cssVar === 'string' && row.cssVar.startsWith('--')) {
      target.add(row.cssVar);
    }
    if (row.entry?.kind === 'modifier' && typeof row.entry.context === 'string' && typeof row.path === 'string') {
      const dot = row.path.indexOf('.');
      if (dot > 0) {
        const root = row.path.slice(0, dot);
        const prefix = `${root}.${row.entry.context}.`;
        if (row.path.startsWith(prefix)) {
          aliasRoots.add(root);
          target.add(`--todae-${root}-${row.path.slice(prefix.length).replaceAll('.', '-')}`);
        }
      }
    }
  }
  for (const row of rows) {
    if (typeof row.path !== 'string') continue;
    const dot = row.path.indexOf('.');
    if (dot <= 0) continue;
    const root = row.path.slice(0, dot);
    const basePrefix = `${root}.base.`;
    if (aliasRoots.has(root) && row.path.startsWith(basePrefix)) {
      target.add(`--todae-${root}-${row.path.slice(basePrefix.length).replaceAll('.', '-')}`);
    }
  }
}

function loadBuiltinVars(): Set<string> {
  if (cachedBuiltinVars) return cachedBuiltinVars;
  const root = findPackageRoot();
  const raw = JSON.parse(readFileSync(join(root, 'tokens/tokens.generated.json'), 'utf8')) as TodaeTokenCatalog;
  const vars = new Set<string>(EXTRA_CSS_VARS);
  addCatalogRows(vars, raw.tokens ?? []);
  cachedBuiltinVars = vars;
  return vars;
}

function loadExtraCatalogVars(catalog: unknown): Set<string> {
  const vars = new Set<string>();
  if (!catalog) return vars;
  if (typeof catalog === 'string') {
    const abs = resolve(catalog);
    const stat = statSync(abs);
    const cached = cachedCatalogFiles.get(abs);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.vars;
    const parsed = JSON.parse(readFileSync(abs, 'utf8')) as TodaeTokenCatalog;
    addCatalogRows(vars, parsed.tokens ?? []);
    cachedCatalogFiles.set(abs, { mtimeMs: stat.mtimeMs, size: stat.size, vars });
    return vars;
  }
  if (Array.isArray(catalog)) {
    for (const item of catalog) {
      if (typeof item === 'string' && item.startsWith('--')) vars.add(item);
    }
    return vars;
  }
  if (typeof catalog === 'object' && 'tokens' in catalog && Array.isArray((catalog as TodaeTokenCatalog).tokens)) {
    addCatalogRows(vars, (catalog as TodaeTokenCatalog).tokens);
  }
  return vars;
}

function resolveSeverity(raw: unknown, fallback: 'error' | 'warning'): 'error' | 'warning' {
  const value = typeof raw === 'function' ? (raw as () => unknown)() : raw;
  return value === 'warning' || value === 'error' ? value : fallback;
}

function reportProblem(problem: {
  result: StylelintResult;
  ruleName: string;
  node: PostcssNode;
  message: string;
  index?: number;
  endIndex?: number;
  severity?: unknown;
}): void {
  const { result, ruleName, node, index, endIndex } = problem;
  const meta = result.stylelint;
  const range =
    typeof node.rangeBy === 'function'
      ? index !== undefined && endIndex !== undefined
        ? node.rangeBy({ index, endIndex })
        : node.rangeBy({})
      : undefined;
  const line = range?.start?.line ?? node.source?.start?.line ?? 1;
  const defaultSeverity = meta?.config?.defaultSeverity ?? 'error';
  const severity = resolveSeverity(
    problem.severity !== undefined ? problem.severity : meta?.ruleSeverities?.[ruleName],
    defaultSeverity,
  );

  if (meta?.quiet && severity === 'warning') return;

  const ranges = meta?.disabledRanges?.[ruleName] ?? meta?.disabledRanges?.all ?? [];
  const disabled = ranges.some(
    (entry) =>
      entry.start <= line &&
      (entry.end === undefined || entry.end >= line) &&
      (!entry.rules || entry.rules.includes(ruleName)),
  );
  if (disabled) {
    if (meta) {
      meta.disabledWarnings ??= [];
      meta.disabledWarnings.push({ rule: ruleName, line });
    }
    if (!meta?.config?.ignoreDisables) return;
  }

  if (meta) {
    if (severity === 'error') meta.stylelintError = true;
    else if (severity === 'warning') meta.stylelintWarning = true;
  }

  const customMessage = meta?.customMessages?.[ruleName];
  const resolvedCustom = typeof customMessage === 'function' ? (customMessage as () => unknown)() : customMessage;
  const baseMessage = typeof resolvedCustom === 'string' ? resolvedCustom : problem.message;
  const text = baseMessage.endsWith(`(${ruleName})`) ? baseMessage : `${baseMessage} (${ruleName})`;

  const warnOptions: Record<string, unknown> = {
    node,
    rule: ruleName,
    severity,
  };
  if (range) {
    warnOptions.start = range.start;
    warnOptions.end = range.end;
  } else if (index !== undefined && endIndex !== undefined) {
    warnOptions.index = index;
    warnOptions.endIndex = endIndex;
  }
  const customUrl = meta?.customUrls?.[ruleName];
  if (customUrl) warnOptions.url = customUrl;

  result.warn(text, warnOptions);
}

function valueOffsetOf(decl: PostcssDecl): number {
  return decl.prop.length + (decl.raws?.between?.length ?? 2);
}

function insideAtRule(node: PostcssNode, predicate: (atRule: PostcssAtRule) => boolean): boolean {
  let current = node.parent;
  while (current) {
    if (current.type === 'atrule' && predicate(current as PostcssAtRule)) return true;
    current = current.parent;
  }
  return false;
}

function insideForcedColors(node: PostcssNode): boolean {
  return insideAtRule(
    node,
    (atRule) =>
      atRule.name.toLowerCase() === 'media' &&
      /\(\s*forced-colors\s*:\s*active\s*\)/i.test(atRule.params) &&
      !/\bnot\s+\(\s*forced-colors\s*:\s*active\s*\)/i.test(atRule.params),
  );
}

function insideThemeBlock(node: PostcssNode): boolean {
  return insideAtRule(node, (atRule) => atRule.name.toLowerCase() === 'theme');
}

function fileNameOf(node: PostcssNode): string {
  const root = typeof node.root === 'function' ? node.root() : node;
  const file = root.source?.input?.file ?? '';
  const slash = Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\'));
  return slash < 0 ? file : file.slice(slash + 1);
}

function parseCssValue(input: string): ValueToken[] {
  const stack: ValueToken[][] = [[]];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '/' && input[i + 1] === '*') {
      const end = input.indexOf('*/', i + 2);
      i = end < 0 ? input.length : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\') i += 1;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === ',' || ch === '/') {
      stack[stack.length - 1]!.push({ type: 'div', value: ch, sourceIndex: i });
      i += 1;
      continue;
    }
    if (ch === ')') {
      if (stack.length > 1) stack.pop();
      i += 1;
      continue;
    }
    if (ch === '(') {
      const nodes: ValueToken[] = [];
      stack[stack.length - 1]!.push({ type: 'function', value: '', nodes, sourceIndex: i });
      stack.push(nodes);
      i += 1;
      continue;
    }

    const start = i;
    while (i < input.length) {
      const c = input[i]!;
      if (/\s/.test(c) || c === ',' || c === '/' || c === '(' || c === ')' || c === '"' || c === "'") break;
      i += 1;
    }
    const word = input.slice(start, i);
    if (input[i] === '(') {
      const nodes: ValueToken[] = [];
      stack[stack.length - 1]!.push({ type: 'function', value: word, nodes, sourceIndex: start });
      stack.push(nodes);
      i += 1;
    } else if (word) {
      stack[stack.length - 1]!.push({ type: 'word', value: word, sourceIndex: start });
    }
  }

  return stack[0]!;
}

function isHairline(prop: string): boolean {
  if (BORDER_SHORTHANDS.has(prop)) return true;
  if (prop === 'border-width' || prop === 'outline-width' || prop === 'column-rule-width') return true;
  return /^border(?:-[a-z]+)+-width$/.test(prop);
}

function isSpacing(prop: string): boolean {
  return /^(margin|padding|inset|gap|row-gap|column-gap|scroll-margin|scroll-padding)(-|$)/.test(prop);
}

function isRadius(prop: string): boolean {
  return prop === 'border-radius' || prop.endsWith('-radius');
}

function isColorProperty(prop: string): boolean {
  return prop === 'color' || prop === 'fill' || prop === 'stroke' || prop.endsWith('-color');
}

function isShadow(prop: string): boolean {
  return prop === 'box-shadow' || prop === 'text-shadow';
}

function modeOf(prop: string): ValueMode | null {
  const lower = prop.toLowerCase();
  if (lower.startsWith('--')) return null;
  if (lower === 'font-size' || lower === 'font') return 'font-size';
  if (isRadius(lower)) return 'radius';
  if (isSpacing(lower)) return 'spacing';
  if (isHairline(lower)) return 'line-width';
  if (isShadow(lower)) return 'shadow';
  if (lower === 'background' || lower === 'background-image') return 'background';
  if (isColorProperty(lower)) return 'color';
  return null;
}

function isNumeric(word: string): boolean {
  return /^[+-]?(?:\d+|\d*\.\d+)(?:[a-z%]+)?$/i.test(word);
}

function isPlainNumber(word: string): boolean {
  return /^[+-]?(?:\d+|\d*\.\d+)$/.test(word);
}

function isPercent(word: string): boolean {
  return /^[+-]?(?:\d+|\d*\.\d+)%$/i.test(word);
}

function isHex(word: string): boolean {
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(word);
}

function varFallback(nodes: ValueToken[]): ValueToken[] {
  const comma = nodes.findIndex((node) => node.type === 'div' && node.value === ',');
  return comma < 0 ? [] : nodes.slice(comma + 1);
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j]!;
  }
  return prev[b.length]!;
}

function closestVars(target: string, known: readonly string[]): string[] {
  const prefixMatches = known.filter((candidate) => candidate.startsWith(`${target}-`)).slice(0, 3);
  if (prefixMatches.length > 0) return prefixMatches;
  const maxDist = Math.max(3, Math.floor(target.length / 3));
  return known
    .map((candidate) => ({ candidate, dist: levenshtein(target, candidate) }))
    .filter((entry) => entry.dist <= maxDist)
    .sort((a, b) => a.dist - b.dist || a.candidate.localeCompare(b.candidate))
    .slice(0, 3)
    .map((entry) => entry.candidate);
}

function mentionsDisabled(selector: string): boolean {
  const withoutNegation = selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/gi, '');
  const withoutFalseAttr = withoutNegation.replace(/\[(?:aria|data)-disabled\s*=\s*['"]?false['"]?(?:\s+[is])?\s*\]/gi, '');
  return /\bdisabled\b/i.test(withoutFalseAttr);
}

function createPlugin(
  ruleName: string,
  messages: Record<string, string | ((...args: string[]) => string)>,
  impl: (primary: unknown, secondary?: Record<string, unknown>) => (root: PostcssRoot, result: StylelintResult) => void,
): TodaeStylelintPlugin {
  const rule: StylelintRuleFn = Object.assign(impl, { ruleName, messages });
  return { ruleName, rule };
}

const NO_RAW_VALUE = 'todae/no-raw-value';
const noRawValuePlugin = createPlugin(
  NO_RAW_VALUE,
  {
    rejected: (kind: string, raw: string) =>
      `Unexpected raw ${kind} "${raw}". Use a token, var(--todae-…) or a theme custom property.`,
  },
  (primary, secondary) => (root, result) => {
    if (!primary) return;
    const extraAllowed = new Set<string>(
      Array.isArray(secondary?.allowValues)
        ? (secondary.allowValues as unknown[]).filter((v): v is string => typeof v === 'string').map((v) => v.toLowerCase())
        : [],
    );

    root.walkDecls((decl) => {
      if (insideThemeBlock(decl)) return;
      const mode = modeOf(decl.prop);
      if (!mode) return;
      const propLower = decl.prop.toLowerCase();
      const inForcedColors = insideForcedColors(decl);
      const valueOffset = valueOffsetOf(decl);

      const flag = (raw: string, colorish: boolean, sourceIndex: number): void => {
        const kind = colorish ? 'color' : mode;
        const index = valueOffset + sourceIndex;
        reportProblem({
          result,
          ruleName: NO_RAW_VALUE,
          node: decl,
          message: `Unexpected raw ${kind} "${raw}". Use a token, var(--todae-…) or a theme custom property.`,
          index,
          endIndex: index + raw.length,
          severity: secondary?.severity,
        });
      };

      const walk = (nodes: ValueToken[], inColorFn: boolean, inMath: boolean): void => {
        for (const node of nodes) {
          if (node.type === 'function') {
            const name = node.value.toLowerCase();
            if (name === 'url') continue;
            if (name === 'var') {
              walk(varFallback(node.nodes), inColorFn, inMath);
              continue;
            }
            walk(node.nodes, inColorFn || COLOR_FNS.has(name), inMath || MATH_FNS.has(name));
            continue;
          }
          if (node.type !== 'word') continue;
          const raw = node.value;
          const lower = raw.toLowerCase();
          if (BASE_ALLOWED_VALUES.has(lower) || extraAllowed.has(lower) || SYSTEM_COLORS.has(lower)) continue;
          if (lower === '50%' && isRadius(propLower)) continue;
          if (lower === '1px' && inForcedColors && isHairline(propLower)) continue;

          const colorish = isHex(raw) || NAMED_COLORS.has(lower);
          const numeric = isNumeric(raw);
          if (numeric && inMath && isPlainNumber(raw)) continue;
          if (numeric && inColorFn && isPercent(raw)) continue;

          const colorContext = mode === 'color' || mode === 'background' || mode === 'line-width' || mode === 'shadow' || inColorFn;
          if (colorish && colorContext) {
            flag(raw, true, node.sourceIndex);
            continue;
          }
          if (!numeric) continue;
          if (inColorFn && mode !== 'spacing' && mode !== 'radius' && mode !== 'font-size') {
            flag(raw, true, node.sourceIndex);
            continue;
          }
          if (mode === 'background' || mode === 'shadow') continue;
          if (mode === 'color' && !inColorFn) continue;
          flag(raw, false, node.sourceIndex);
        }
      };

      walk(parseCssValue(decl.value), false, false);
    });
  },
);

const DISABLED_STATE = 'todae/disabled-state';
const disabledStatePlugin = createPlugin(
  DISABLED_STATE,
  {
    opacity:
      'Unexpected opacity on a disabled state. Set color, background-color, and border-color from disabled tokens instead.',
    cursor: (value: string) => `Unexpected cursor "${value}" on a disabled state. Use not-allowed or inherit.`,
  },
  (primary, secondary) => (root, result) => {
    if (!primary) return;

    root.walkRules((ruleNode) => {
      if (!mentionsDisabled(ruleNode.selector)) return;
      ruleNode.each((child) => {
        if (child.type !== 'decl') return;
        const decl = child as PostcssDecl;
        const prop = decl.prop.toLowerCase();
        if (prop === 'opacity') {
          reportProblem({
            result,
            ruleName: DISABLED_STATE,
            node: decl,
            message:
              'Unexpected opacity on a disabled state. Set color, background-color, and border-color from disabled tokens instead.',
            index: 0,
            endIndex: decl.prop.length,
            severity: secondary?.severity,
          });
          return;
        }
        if (prop !== 'cursor') return;
        const value = decl.important ? `${decl.value} !important` : decl.value;
        const normalized = value.trim().toLowerCase();
        if (normalized === 'not-allowed' || normalized === 'inherit') return;
        const valueStart = valueOffsetOf(decl);
        reportProblem({
          result,
          ruleName: DISABLED_STATE,
          node: decl,
          message: `Unexpected cursor "${value}" on a disabled state. Use not-allowed or inherit.`,
          index: valueStart,
          endIndex: valueStart + decl.value.length,
          severity: secondary?.severity,
        });
      });
    });
  },
);

const FOCUS_RING_TOKEN = 'todae/focus-ring-token';
const focusRingTokenPlugin = createPlugin(
  FOCUS_RING_TOKEN,
  {
    rejected: (prop: string, value: string) =>
      `Unexpected ${prop} "${value}". A focus ring uses var(--todae-focus-ring-*) or var(--todae-chip-ring-*) tokens.`,
  },
  (primary, secondary) => (root, result) => {
    if (!primary) return;
    const exceptions: TodaeOutlineException[] = Array.isArray(secondary?.outlineExceptions)
      ? (secondary.outlineExceptions as unknown[]).filter(
          (item): item is TodaeOutlineException =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as TodaeOutlineException).file === 'string' &&
            typeof (item as TodaeOutlineException).value === 'string',
        )
      : [];
    const file = fileNameOf(root);

    root.walkDecls((decl) => {
      if (insideThemeBlock(decl)) return;
      const prop = decl.prop.toLowerCase();
      const trimmed = decl.value.trim();
      if (prop === 'outline') {
        if (trimmed.toLowerCase() === 'none' || trimmed === '0') return;
        if (exceptions.some((item) => item.file === file && item.value === trimmed)) return;
        if (OUTLINE_RE.test(trimmed)) return;
      } else if (prop === 'outline-offset') {
        if (OUTLINE_OFFSET_RE.test(trimmed)) return;
      } else {
        return;
      }

      const valueStart = valueOffsetOf(decl);
      reportProblem({
        result,
        ruleName: FOCUS_RING_TOKEN,
        node: decl,
        message: `Unexpected ${decl.prop} "${decl.value}". A focus ring uses var(--todae-focus-ring-*) or var(--todae-chip-ring-*) tokens.`,
        index: valueStart,
        endIndex: valueStart + decl.value.length,
        severity: secondary?.severity,
      });
    });
  },
);

const KNOWN_TOKEN_VAR = 'todae/known-token-var';
const knownTokenVarPlugin = createPlugin(
  KNOWN_TOKEN_VAR,
  {
    unknown: (name: string) => `Unknown Todae token variable "${name}".`,
  },
  (primary, secondary) => (root, result) => {
    if (!primary) return;
    const known = new Set<string>(loadBuiltinVars());
    for (const extra of loadExtraCatalogVars(secondary?.catalog)) known.add(extra);
    let sortedKnown: string[] | null = null;
    const knownList = (): string[] => {
      if (!sortedKnown) sortedKnown = [...known].sort();
      return sortedKnown;
    };

    root.walkDecls((decl) => {
      const checkVar = (name: string, index: number): void => {
        if (known.has(name)) return;
        const near = closestVars(name.toLowerCase(), knownList());
        const hint = near.length > 0 ? ` Did you mean ${near.join(', ')}?` : '';
        reportProblem({
          result,
          ruleName: KNOWN_TOKEN_VAR,
          node: decl,
          message: `Unknown Todae token variable "${name}".${hint}`,
          index,
          endIndex: index + name.length,
          severity: secondary?.severity,
        });
      };

      if (/^--todae-/i.test(decl.prop)) {
        checkVar(decl.prop, 0);
      }

      const valueOffset = valueOffsetOf(decl);
      const walkValue = (tokens: ValueToken[]): void => {
        for (const token of tokens) {
          if (token.type === 'function') {
            if (token.value.toLowerCase() === 'url') continue;
            walkValue(token.nodes);
            continue;
          }
          if (token.type === 'word' && /^--todae-/i.test(token.value)) {
            checkVar(token.value, valueOffset + token.sourceIndex);
          }
        }
      };
      walkValue(parseCssValue(decl.value));
    });
  },
);

const TAILWIND_LAYER_ORDER = 'todae/tailwind-layer-order';
const tailwindLayerOrderPlugin = createPlugin(
  TAILWIND_LAYER_ORDER,
  {
    missingLayerOrder:
      'Tailwind CSS and @tounsoo/todae/todae.css are imported without a preceding @layer statement putting base before todae before utilities. Add `@layer theme, base, todae, components, utilities;` before the @import statements.',
    nonInlineTheme:
      '@theme without inline evaluates var(--todae-*) on :root and breaks appearance, density, and ThemeProvider switching. Use `@theme inline` or import `@tounsoo/todae/tailwind.css`.',
  },
  (primary, secondary) => (root, result) => {
    if (!primary) return;

    let tailwindImport: { node: PostcssAtRule; order: number } | null = null;
    let todaeImport: { node: PostcssAtRule; order: number } | null = null;
    const layerEntries: Array<{ names: string[]; order: number }> = [];
    let seq = 0;

    root.walkAtRules((atRule) => {
      const order = seq;
      seq += 1;
      const name = atRule.name.toLowerCase();
      const params = atRule.params.trim();

      if (name === 'layer' && atRule.parent === root) {
        const names = params
          .split(',')
          .map((item) => item.trim().split('.')[0]?.trim() ?? '')
          .filter(Boolean);
        if (names.length > 0) layerEntries.push({ names, order });
        return;
      }

      if (name === 'import') {
        if (!tailwindImport && TAILWIND_IMPORT_RE.test(params)) {
          tailwindImport = { node: atRule, order };
        } else if (!todaeImport && TODAE_CSS_IMPORT_RE.test(params)) {
          todaeImport = { node: atRule, order };
        }
        return;
      }

      if (name === 'theme' && atRule.nodes && !/\binline\b/i.test(params)) {
        let referencesTodae = false;
        atRule.walkDecls((decl) => {
          if (/var\(\s*--todae-/.test(decl.value)) referencesTodae = true;
        });
        if (referencesTodae) {
          reportProblem({
            result,
            ruleName: TAILWIND_LAYER_ORDER,
            node: atRule,
            message:
              '@theme without inline evaluates var(--todae-*) on :root and breaks appearance, density, and ThemeProvider switching. Use `@theme inline` or import `@tounsoo/todae/tailwind.css`.',
            severity: secondary?.severity,
          });
        }
      }
    });

    if (tailwindImport && todaeImport) {
      const tw = tailwindImport as { node: PostcssAtRule; order: number };
      const td = todaeImport as { node: PostcssAtRule; order: number };
      const firstImport = tw.order < td.order ? tw : td;
      const declaredLayers: string[] = [];
      for (const entry of layerEntries) {
        if (entry.order > firstImport.order) break;
        for (const layerName of entry.names) {
          if (!declaredLayers.includes(layerName)) declaredLayers.push(layerName);
        }
      }
      const baseIdx = declaredLayers.indexOf('base');
      const todaeIdx = declaredLayers.indexOf('todae');
      const utilitiesIdx = declaredLayers.indexOf('utilities');
      if (baseIdx < 0 || todaeIdx <= baseIdx || utilitiesIdx <= todaeIdx) {
        reportProblem({
          result,
          ruleName: TAILWIND_LAYER_ORDER,
          node: firstImport.node,
          message:
            'Tailwind CSS and @tounsoo/todae/todae.css are imported without a preceding @layer statement putting base before todae before utilities. Add `@layer theme, base, todae, components, utilities;` before the @import statements.',
          severity: secondary?.severity,
        });
      }
    }
  },
);

/** Dependency-free Stylelint plugins exported from `@tounsoo/todae/stylelint`. */
export const plugins: readonly TodaeStylelintPlugin[] = [
  noRawValuePlugin,
  disabledStatePlugin,
  focusRingTokenPlugin,
  knownTokenVarPlugin,
  tailwindLayerOrderPlugin,
];

/** Builds a Stylelint config parameterized with a company token catalog and optional exceptions. */
export function createConfig(options: TodaeStylelintOptions = {}): TodaeStylelintConfig {
  return {
    plugins: [...plugins],
    rules: {
      [NO_RAW_VALUE]: options.allowValues?.length ? [true, { allowValues: [...options.allowValues] }] : true,
      [DISABLED_STATE]: true,
      [FOCUS_RING_TOKEN]: options.outlineExceptions?.length
        ? [true, { outlineExceptions: [...options.outlineExceptions] }]
        : true,
      [KNOWN_TOKEN_VAR]: options.catalog ? [true, { catalog: options.catalog }] : true,
      [TAILWIND_LAYER_ORDER]: true,
    },
  };
}

/** Recommended Stylelint configuration for apps and company design systems built on `@tounsoo/todae`. */
export const config: TodaeStylelintConfig = createConfig();

export default config;
