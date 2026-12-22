export type ParsedAttr = {
  name: string;
  /** How the attribute value was written in JSX. */
  kind: 'boolean' | 'string' | 'expression';
  /** Unquoted string literal value (for string attrs or `{ 'literal' }` expressions), or trimmed expression source. */
  rawValue: string | undefined;
  /** True when `rawValue` is a static string literal (either `prop="x"` or `prop={'x'}`). */
  isStaticString: boolean;
};

export type ScannedJsxTag = {
  /** Leading identifier before the first dot, e.g. `Button` or `Field`. */
  rootName: string;
  /** Remaining dot-separated segments, e.g. `['Root']` or `['Button', 'Root']`, empty for bare `<Button>`. */
  parts: readonly string[];
  /** 1-based line number of the opening `<`. */
  line: number;
  /** Attributes parsed from the opening tag. */
  attrs: readonly ParsedAttr[];
  /** Whether the opening tag contained `{...spread}`. */
  hasSpread: boolean;
  /** True for `<Tag />`. */
  selfClosing: boolean;
  /** Raw source slice between `>` and matching `</Tag>`, when non-self-closing and matched. */
  childrenSource: string | undefined;
};

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

export function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function maskRange(source: string, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end; i += 1) {
    out += source.charCodeAt(i) === 10 ? '\n' : ' ';
  }
  return out;
}

function skipBlockComment(source: string, start: number): number {
  let i = start + 2;
  while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
  return Math.min(source.length, i + 2);
}

function skipLineComment(source: string, start: number): number {
  let i = start + 2;
  while (i < source.length && source[i] !== '\n') i += 1;
  return i;
}

function skipQuoted(source: string, start: number, quote: '"' | "'" | '`'): number {
  let i = start + 1;
  while (i < source.length) {
    const ch = source[i]!;
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    if (quote !== '`' && ch === '\n') return i;
    i += 1;
  }
  return source.length;
}

/**
 * If `source[i]` begins a JS comment or quoted string, returns `{ kind, end }`;
 * otherwise `null`. Centralizes lexical dispatch across scanner loops.
 */
function matchJsToken(source: string, i: number, allowBacktick = true): { kind: 'comment' | 'string'; end: number } | null {
  const ch = source[i];
  const next = source[i + 1];
  if (ch === '/' && next === '/') return { kind: 'comment', end: skipLineComment(source, i) };
  if (ch === '/' && next === '*') return { kind: 'comment', end: skipBlockComment(source, i) };
  if (ch === '"' || ch === "'" || (allowBacktick && ch === '`')) {
    return { kind: 'string', end: skipQuoted(source, i, ch) };
  }
  return null;
}

/**
 * Replaces JS `//` and `/* ... *\/` comments with spaces while preserving
 * line numbers and keeping quoted strings intact.
 */
export function stripJsComments(source: string): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const token = matchJsToken(source, i);
    if (token) {
      out += token.kind === 'comment' ? maskRange(source, i, token.end) : source.slice(i, token.end);
      i = token.end;
      continue;
    }
    out += source[i]!;
    i += 1;
  }
  return out;
}

/** Replaces CSS `/* ... *\/` comments with spaces while preserving line numbers. */
export function stripCssComments(source: string): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const ch = source[i]!;
    if (ch === '"' || ch === "'") {
      const end = skipQuoted(source, i, ch);
      out += source.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = skipBlockComment(source, i);
      out += maskRange(source, i, end);
      i = end;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function isLikelyJsxStart(source: string, ltIndex: number): boolean {
  let j = ltIndex - 1;
  while (j >= 0 && (source[j] === ' ' || source[j] === '\t')) j -= 1;
  if (j < 0) return true;
  const prev = source[j]!;
  if (/[A-Za-z0-9_$]/.test(prev)) {
    const keyword = source.slice(0, j + 1).match(/([A-Za-z_$][\w$]*)$/)?.[1];
    return (
      keyword === 'return' ||
      keyword === 'case' ||
      keyword === 'yield' ||
      keyword === 'await' ||
      keyword === 'export' ||
      keyword === 'default'
    );
  }
  return prev !== ')' && prev !== ']';
}

type OpenTagBounds = {
  attrStart: number;
  attrEnd: number;
  tagEnd: number;
  selfClosing: boolean;
};

function scanOpenTagBounds(source: string, attrStart: number): OpenTagBounds | null {
  let i = attrStart;
  while (i < source.length) {
    const token = matchJsToken(source, i, false);
    if (token) {
      i = token.end;
      continue;
    }
    const ch = source[i]!;
    if (ch === '{') {
      i = findMatchingBrace(source, i) + 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '>') {
      return { attrStart, attrEnd: i, tagEnd: i + 1, selfClosing: true };
    }
    if (ch === '>') {
      return { attrStart, attrEnd: i, tagEnd: i, selfClosing: false };
    }
    i += 1;
  }
  return null;
}

/**
 * Given the index of an opening `{`, returns the index of its matching `}`
 * (or `source.length` if unbalanced), tracking nested braces, strings, comments
 * and embedded JSX children so apostrophes in JSX text (`<div>Don't</div>`) do
 * not swallow closing braces.
 */
export function findMatchingBrace(source: string, openIndex: number): number {
  let i = openIndex + 1;
  let depth = 1;
  const jsxStack: string[] = [];

  while (i < source.length && depth > 0) {
    const inJsxChildren = jsxStack.length > 0;
    const ch = source[i]!;

    if (!inJsxChildren) {
      const token = matchJsToken(source, i);
      if (token) {
        i = token.end;
        continue;
      }
      if (ch === '{') {
        depth += 1;
        i += 1;
        continue;
      }
      if (ch === '}') {
        depth -= 1;
        if (depth === 0) return i;
        i += 1;
        continue;
      }
    } else if (ch === '{') {
      i = findMatchingBrace(source, i) + 1;
      continue;
    }

    if (ch === '<') {
      if (source[i + 1] === '/') {
        const closeMatch = source.slice(i).match(/^<\/\s*([A-Za-z_$][\w$.]*)?\s*>/);
        if (closeMatch) {
          const closeName = closeMatch[1] ?? '';
          for (let k = jsxStack.length - 1; k >= 0; k -= 1) {
            if (jsxStack[k] === closeName) {
              jsxStack.splice(k);
              break;
            }
          }
          i += closeMatch[0].length;
          continue;
        }
      }
      if (source[i + 1] === '>') {
        jsxStack.push('');
        i += 2;
        continue;
      }
      if (inJsxChildren || isLikelyJsxStart(source, i)) {
        const openMatch = source.slice(i).match(/^<([A-Za-z_$][\w$]*(?:\.[A-Za-z0-9_$]+)*)(?=[\s/>])/);
        if (openMatch) {
          const fullName = openMatch[1]!;
          const bounds = scanOpenTagBounds(source, i + openMatch[0].length);
          if (bounds) {
            if (!bounds.selfClosing && !VOID_HTML_TAGS.has(fullName)) jsxStack.push(fullName);
            i = bounds.tagEnd + 1;
            continue;
          }
        }
      }
    }

    i += 1;
  }
  return source.length;
}

function unquoteStaticString(expr: string): string | undefined {
  const trimmed = expr.trim();
  if (trimmed.length < 2) return undefined;
  const quote = trimmed[0];
  if (quote !== '"' && quote !== "'" && quote !== '`') return undefined;
  if (trimmed[trimmed.length - 1] !== quote) return undefined;
  const inner = trimmed.slice(1, -1);
  if (quote === '`' && inner.includes('${')) return undefined;
  for (let i = 0; i < inner.length; i += 1) {
    if (inner[i] === '\\') {
      i += 1;
      continue;
    }
    if (inner[i] === quote) return undefined;
  }
  return inner;
}

export function parseAttributes(attrSource: string): { attrs: ParsedAttr[]; hasSpread: boolean } {
  const attrs: ParsedAttr[] = [];
  let hasSpread = false;
  let i = 0;
  while (i < attrSource.length) {
    while (i < attrSource.length && /\s/.test(attrSource[i]!)) i += 1;
    if (i >= attrSource.length) break;
    if (attrSource[i] === '{') {
      const close = findMatchingBrace(attrSource, i);
      if (attrSource.slice(i + 1, close).trimStart().startsWith('...')) hasSpread = true;
      i = close + 1;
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
      attrs.push({ name, kind: 'boolean', rawValue: undefined, isStaticString: false });
      continue;
    }
    i += 1;
    while (i < attrSource.length && /\s/.test(attrSource[i]!)) i += 1;
    const ch = attrSource[i];
    if (ch === '"' || ch === "'") {
      const end = skipQuoted(attrSource, i, ch);
      const rawValue = attrSource.slice(i + 1, end - (attrSource[end - 1] === ch ? 1 : 0));
      attrs.push({ name, kind: 'string', rawValue, isStaticString: true });
      i = end;
      continue;
    }
    if (ch === '{') {
      const close = findMatchingBrace(attrSource, i);
      const expr = attrSource.slice(i + 1, close).trim();
      const staticStr = unquoteStaticString(expr);
      attrs.push({
        name,
        kind: 'expression',
        rawValue: staticStr ?? expr,
        isStaticString: staticStr !== undefined,
      });
      i = close + 1;
      continue;
    }
  }
  return { attrs, hasSpread };
}

type OpenFrame = {
  fullName: string;
  bodyStart: number;
  tag?: ScannedJsxTag;
};

/**
 * Scans JSX opening tags across a TSX/JSX snippet without tripping on
 * comments, JS string literals, JSX text apostrophes (`<p>Don't</p>`),
 * `>` inside quoted attribute strings (`placeholder="a > b"`), or TS generics.
 */
export function scanJsxTags(source: string): ScannedJsxTag[] {
  const tags: ScannedJsxTag[] = [];

  function scanRegion(start: number, end: number): void {
    const jsxStack: OpenFrame[] = [];
    let i = start;

    while (i < end) {
      const inJsxChildren = jsxStack.length > 0;
      const ch = source[i]!;

      if (!inJsxChildren) {
        const token = matchJsToken(source, i);
        if (token) {
          i = Math.min(end, token.end);
          continue;
        }
      } else if (ch === '{') {
        const close = Math.min(end, findMatchingBrace(source, i));
        scanRegion(i + 1, close);
        i = close + 1;
        continue;
      }

      if (ch === '<') {
        if (source[i + 1] === '/') {
          const closeMatch = source.slice(i, end).match(/^<\/\s*([A-Za-z_$][\w$.]*)?\s*>/);
          if (closeMatch) {
            const closeName = closeMatch[1] ?? '';
            for (let k = jsxStack.length - 1; k >= 0; k -= 1) {
              if (jsxStack[k]!.fullName === closeName) {
                const popped = jsxStack.splice(k)[0]!;
                if (popped.tag) popped.tag.childrenSource = source.slice(popped.bodyStart, i);
                break;
              }
            }
            i += closeMatch[0].length;
            continue;
          }
        }

        if (source[i + 1] === '>') {
          jsxStack.push({ fullName: '', bodyStart: i + 2 });
          i += 2;
          continue;
        }

        if (inJsxChildren || isLikelyJsxStart(source, i)) {
          const openMatch = source.slice(i, end).match(/^<([A-Za-z_$][\w$]*(?:\.[A-Za-z0-9_$]+)*)(?=[\s/>])/);
          if (openMatch) {
            const fullName = openMatch[1]!;
            const bounds = scanOpenTagBounds(source, i + openMatch[0].length);
            if (bounds && bounds.tagEnd < end) {
              const attrSlice = source.slice(bounds.attrStart, bounds.attrEnd);
              let recorded: ScannedJsxTag | undefined;
              if (/^[A-Z]/.test(fullName)) {
                const [rootName, ...parts] = fullName.split('.');
                const { attrs, hasSpread } = parseAttributes(attrSlice);
                recorded = {
                  rootName: rootName!,
                  parts,
                  line: lineAt(source, i),
                  attrs,
                  hasSpread,
                  selfClosing: bounds.selfClosing,
                  childrenSource: undefined,
                };
                tags.push(recorded);
              }

              // Also scan inside `{...}` attribute expressions so nested JSX (e.g. render props) is checked.
              let ai = bounds.attrStart;
              while (ai < bounds.attrEnd) {
                const token = matchJsToken(source, ai, false);
                if (token) {
                  ai = token.end;
                  continue;
                }
                if (source[ai] === '{') {
                  const aclose = Math.min(bounds.attrEnd, findMatchingBrace(source, ai));
                  scanRegion(ai + 1, aclose);
                  ai = aclose + 1;
                  continue;
                }
                ai += 1;
              }

              if (!bounds.selfClosing && !VOID_HTML_TAGS.has(fullName)) {
                jsxStack.push({ fullName, bodyStart: bounds.tagEnd + 1, tag: recorded });
              }
              i = bounds.tagEnd + 1;
              continue;
            }
          }
        }
      }

      i += 1;
    }
  }

  scanRegion(0, source.length);
  return tags;
}

/**
 * Returns the leading intrinsic HTML tag name (e.g. `div`, `a`, `button`) returned
 * by a render function expression `(props) => ...` or `function(props) { return ... }`,
 * ignoring nested arrow functions inside a block body.
 */
export function returnedIntrinsicTag(fnSource: string): string | undefined {
  const clean = stripJsComments(fnSource).trim();
  // Locate the top-level `=>` or `function(...) {` body.
  let parenDepth = 0;
  let braceDepth = 0;
  let bodyStart = -1;
  let isBlock = false;

  for (let i = 0; i < clean.length; i += 1) {
    const token = matchJsToken(clean, i);
    if (token) {
      i = token.end - 1;
      continue;
    }
    const ch = clean[i]!;
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '{') {
      if (parenDepth === 0 && braceDepth === 0 && clean.slice(0, i).trimStart().startsWith('function')) {
        bodyStart = i + 1;
        isBlock = true;
        break;
      }
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (parenDepth === 0 && braceDepth === 0 && ch === '=' && clean[i + 1] === '>') {
      let j = i + 2;
      while (j < clean.length && /\s/.test(clean[j]!)) j += 1;
      if (clean[j] === '{') {
        bodyStart = j + 1;
        isBlock = true;
      } else {
        bodyStart = j;
        isBlock = false;
      }
      break;
    }
  }

  if (bodyStart === -1) return undefined;

  const unwrapLeadingTag = (expr: string): string | undefined => {
    let s = expr.trimStart();
    while (s.startsWith('(')) s = s.slice(1).trimStart();
    return s.match(/^<\s*([a-z][a-z0-9-]*)\b/)?.[1];
  };

  if (!isBlock) return unwrapLeadingTag(clean.slice(bodyStart));

  // Inside a block body, find top-level `return` statements (ignoring nested functions/blocks).
  let depth = 0;
  for (let i = bodyStart; i < clean.length; i += 1) {
    const token = matchJsToken(clean, i);
    if (token) {
      i = token.end - 1;
      continue;
    }
    const ch = clean[i]!;
    if (ch === '{' || ch === '(') {
      depth += 1;
      continue;
    }
    if (ch === '}' || ch === ')') {
      if (depth === 0) break;
      depth -= 1;
      continue;
    }
    if (depth === 0 && clean.startsWith('return', i) && !/[\w$]/.test(clean[i - 1] ?? '') && !/[\w$]/.test(clean[i + 6] ?? '')) {
      const tag = unwrapLeadingTag(clean.slice(i + 6));
      if (tag) return tag;
    }
  }
  return undefined;
}
