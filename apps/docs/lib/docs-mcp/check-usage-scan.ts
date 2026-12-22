export type ParsedAttr = {
  name: string;
  kind: 'boolean' | 'string' | 'expression';
  rawValue: string | undefined;
  isStaticString: boolean;
};

export type ScannedJsxTag = {
  rootName: string;
  parts: readonly string[];
  line: number;
  attrs: readonly ParsedAttr[];
  hasSpread: boolean;
  selfClosing: boolean;
  childrenSource: string | undefined;
  ancestors: readonly string[];
};

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const FRAGMENT_FRAME = Symbol('fragment');
type FrameName = string | typeof FRAGMENT_FRAME;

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
  exprRanges: Array<{ start: number; end: number }>;
};

function scanOpenTagBounds(source: string, attrStart: number): OpenTagBounds | null {
  const exprRanges: Array<{ start: number; end: number }> = [];
  let i = attrStart;
  while (i < source.length) {
    const token = matchJsToken(source, i, false);
    if (token) {
      i = token.end;
      continue;
    }
    const ch = source[i]!;
    if (ch === '{') {
      const close = findMatchingBrace(source, i);
      exprRanges.push({ start: i + 1, end: close });
      i = close + 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '>') {
      return { attrStart, attrEnd: i, tagEnd: i + 1, selfClosing: true, exprRanges };
    }
    if (ch === '>') {
      return { attrStart, attrEnd: i, tagEnd: i, selfClosing: false, exprRanges };
    }
    i += 1;
  }
  return null;
}

type OpenFrame = {
  fullName: FrameName;
  bodyStart: number;
  tag?: ScannedJsxTag;
};

type WalkOptions = {
  stopAtBraceClose: boolean;
  collect?: ScannedJsxTag[];
  outerAncestors?: readonly string[];
};

function walkJsxRegion(source: string, start: number, end: number, options: WalkOptions): number {
  const jsxStack: OpenFrame[] = [];
  let braceDepth = options.stopAtBraceClose ? 1 : 0;
  let i = start;

  const currentAncestors = (): string[] => {
    const list = options.outerAncestors ? [...options.outerAncestors] : [];
    for (const frame of jsxStack) {
      if (typeof frame.fullName === 'string' && /^[A-Z]/.test(frame.fullName)) {
        list.push(frame.fullName);
      }
    }
    return list;
  };

  while (i < end) {
    const inJsxChildren = jsxStack.length > 0;
    const ch = source[i]!;

    if (!inJsxChildren) {
      const token = matchJsToken(source, i);
      if (token) {
        i = Math.min(end, token.end);
        continue;
      }
      if (options.stopAtBraceClose) {
        if (ch === '{') {
          braceDepth += 1;
          i += 1;
          continue;
        }
        if (ch === '}') {
          braceDepth -= 1;
          if (braceDepth === 0) return i;
          i += 1;
          continue;
        }
      }
    } else if (ch === '{') {
      const close = Math.min(end, findMatchingBrace(source, i));
      if (options.collect) {
        walkJsxRegion(source, i + 1, close, {
          stopAtBraceClose: false,
          collect: options.collect,
          outerAncestors: currentAncestors(),
        });
      }
      i = close + 1;
      continue;
    }

    if (ch === '<') {
      if (source[i + 1] === '/') {
        const closeMatch = source.slice(i, end).match(/^<\/\s*([A-Za-z_$][\w$.]*)?\s*>/);
        if (closeMatch) {
          const closeName: FrameName = closeMatch[1] ?? FRAGMENT_FRAME;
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
        jsxStack.push({ fullName: FRAGMENT_FRAME, bodyStart: i + 2 });
        i += 2;
        continue;
      }

      if (inJsxChildren || isLikelyJsxStart(source, i)) {
        const openMatch = source.slice(i, end).match(/^<([A-Za-z_$][\w$]*(?:\.[A-Za-z0-9_$]+)*)(?=[\s/>])/);
        if (openMatch) {
          const fullName = openMatch[1]!;
          const bounds = scanOpenTagBounds(source, i + openMatch[0].length);
          if (bounds && bounds.tagEnd < end) {
            let recorded: ScannedJsxTag | undefined;
            const ancestors = options.collect ? currentAncestors() : [];
            if (options.collect && /^[A-Z]/.test(fullName)) {
              const [rootName, ...parts] = fullName.split('.');
              const { attrs, hasSpread } = parseAttributes(source.slice(bounds.attrStart, bounds.attrEnd));
              recorded = {
                rootName: rootName!,
                parts,
                line: lineAt(source, i),
                attrs,
                hasSpread,
                selfClosing: bounds.selfClosing,
                childrenSource: undefined,
                ancestors,
              };
              options.collect.push(recorded);
            }

            if (options.collect) {
              const attrAncestors = /^[A-Z]/.test(fullName) ? [...ancestors, fullName] : ancestors;
              for (const range of bounds.exprRanges) {
                walkJsxRegion(source, range.start, Math.min(bounds.attrEnd, range.end), {
                  stopAtBraceClose: false,
                  collect: options.collect,
                  outerAncestors: attrAncestors,
                });
              }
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

  return end;
}

export function findMatchingBrace(source: string, openIndex: number): number {
  return walkJsxRegion(source, openIndex + 1, source.length, { stopAtBraceClose: true });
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
    const comment = matchJsToken(attrSource, i, false);
    if (comment && comment.kind === 'comment') {
      i = comment.end;
      continue;
    }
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

export function scanJsxTags(source: string): ScannedJsxTag[] {
  const tags: ScannedJsxTag[] = [];
  walkJsxRegion(source, 0, source.length, { stopAtBraceClose: false, collect: tags });
  return tags;
}

export function returnedIntrinsicTag(fnSource: string): string | undefined {
  const clean = stripJsComments(fnSource).trim();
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
