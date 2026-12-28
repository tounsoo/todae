// Plain JavaScript: remarkPageMetadata.mjs, which next.config.mjs loads, imports it. It has no file paths, so the docs MCP route can bundle it.

export const DESCRIPTION_LIMIT = 160;

export const DESCRIPTION_MIN = 50;

// Hangul, CJK and full-width forms draw about twice as wide as a Latin letter.
const WIDE = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-｠￠-￦]/u;

export function descriptionWidth(text) {
  let width = 0;
  for (const char of text) width += WIDE.test(char) ? 2 : 1;
  return width;
}

function plainText(node) {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value;
  if (node.type === 'break') return ' ';
  // `{' '}` and other string literals in MDX text are text too.
  if (node.type === 'mdxTextExpression') return /^\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*$/s.exec(node.value)?.[2].replace(/\\(.)/g, '$1') ?? '';
  return (node.children ?? []).map(plainText).join('');
}

// A period after one of these ends an abbreviation, not a sentence.
// The last sentence ends in . ! or ? (or their CJK forms), perhaps inside a closing quote or bracket.
const SENTENCE_END = /[.!?。！？]["'”’)\]」』]*$/;

const ABBREVIATION = /\b(?:e\.g|i\.e|vs|etc|cf|approx)$/i;

export function summarize(text, limit = DESCRIPTION_LIMIT) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (descriptionWidth(flat) <= limit && SENTENCE_END.test(flat)) return flat;
  let fits = '';
  for (const end of flat.matchAll(/[.!?]["'”’)\]」』]*(?= )|[。！？]["'”’)\]」』]*/g)) {
    const head = flat.slice(0, end.index + end[0].length).trimEnd();
    if (ABBREVIATION.test(head.replace(/[.!?]["'”’)\]」』]*$/, ''))) continue;
    if (descriptionWidth(head) > limit) break;
    fits = head;
  }
  return fits;
}

export function pageSummary(tree, limit = DESCRIPTION_LIMIT) {
  const index = tree.children.findIndex((node) => node.type === 'heading' && node.depth === 1);
  if (index < 0) return null;
  const rest = tree.children.slice(index + 1);
  const end = rest.findIndex((node) => node.type === 'heading');
  const paragraph = rest.slice(0, end < 0 ? rest.length : end).find((node) => node.type === 'paragraph');
  const title = plainText(tree.children[index]).trim();
  return { title, description: paragraph ? summarize(plainText(paragraph), limit) : '' };
}
