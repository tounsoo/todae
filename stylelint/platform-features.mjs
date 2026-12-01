// The CSS features the design system's sheets use, each classed once, so the Native platform page
// (apps/docs/app/(en)/platform/page.mdx and its Korean twin) can't miss one.
//
// A feature is an at-rule (`@scope`), a kind of container query (`@container style()`), a pseudo-class
// or pseudo-element (`:has`, `::backdrop`), a property (`field-sizing`), a function (`anchor`), a unit
// (`dvh`) or relative color syntax (`relative-color`). Each one a sheet uses is in exactly one of:
//
// - PAGE: listed on /platform. The value is the link its bullet has, and both pages must have it.
//   `todae/platform-feature` and `pnpm check:self` (scripts/docs-claims.mjs) check it.
// - POLISH: used but not needed. The value says what a browser without it does, which is the
//   "What Safari and Firefox do differently" section's business, or nothing a person sees.
// - BASELINE: every browser at the page's floors (Chrome 128, Firefox 147, Safari 26) has it.

const ANCHOR = 'https://developer.mozilla.org/docs/Web/CSS/CSS_anchor_positioning';
const DIALOG = 'https://developer.mozilla.org/docs/Web/HTML/Element/dialog';
const PROPERTY = 'https://developer.mozilla.org/docs/Web/CSS/@property';

/** @type {Record<string, string>} */
export const PAGE = {
  'anchor-name': ANCHOR,
  'position-anchor': ANCHOR,
  'position-area': ANCHOR,
  'position-try-fallbacks': ANCHOR,
  '@position-try': ANCHOR,
  anchor: ANCHOR,
  ':popover-open': 'https://developer.mozilla.org/docs/Web/API/Popover_API',
  '::backdrop': DIALOG,
  ':modal': DIALOG,
  '::details-content': 'https://developer.mozilla.org/docs/Web/CSS/::details-content',
  'field-sizing': 'https://developer.mozilla.org/docs/Web/CSS/field-sizing',
  '@scope': 'https://developer.mozilla.org/docs/Web/CSS/@scope',
  ':dir': 'https://developer.mozilla.org/docs/Web/CSS/:dir',
  ':has': 'https://developer.mozilla.org/docs/Web/CSS/:has',
  'text-wrap': 'https://developer.mozilla.org/docs/Web/CSS/text-wrap',
  '-webkit-line-clamp': 'https://developer.mozilla.org/docs/Web/CSS/line-clamp',
  '-webkit-box-orient': 'https://developer.mozilla.org/docs/Web/CSS/line-clamp',
  'scrollbar-gutter': 'https://developer.mozilla.org/docs/Web/CSS/scrollbar-gutter',
  '@layer': 'https://developer.mozilla.org/docs/Web/CSS/@layer',
  'relative-color': 'https://developer.mozilla.org/docs/Web/CSS/color_value/oklch',
  '@property': PROPERTY,
  syntax: PROPERTY,
  inherits: PROPERTY,
  'initial-value': PROPERTY,
  '@starting-style': 'https://developer.mozilla.org/docs/Web/CSS/@starting-style',
  '@container style()': 'https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries',
  dvh: 'https://developer.mozilla.org/docs/Web/CSS/length#dynamic',
};

/** @type {Record<string, string>} */
export const POLISH = {
  'interpolate-size': 'Without it a growing message takes its height at once (Conversation).',
  'calc-size': 'Without it a branch or toast changes its height at once (Disclosure, Nav, Toast).',
  'overflow-anchor': 'Without it the browser keeps its own scroll anchoring (Conversation).',
  'anchor-scope': "Without it, inside @supports (anchor-name), Tabs' indicator moves at once.",
  'scroll-target-group': 'Without it Contents marks its current link once its script runs.',
  ':target-current': 'Without it Contents marks its current link once its script runs.',
  '::picker': "Without customizable select, Field.Select shows the browser's own list.",
  '::picker-icon': "Without customizable select, Field.Select keeps the browser's arrow.",
  '::checkmark': "Without customizable select, Field.Select shows the browser's own list.",
  shape: "Inside @supports (clip-path: shape()), the fill drawn on Slider's thumb; without it the track draws the fill.",
  'box-decoration-break': 'The -webkit- form covers Safari; wrapped inline code keeps its padding either way.',
  'forced-color-adjust': 'Only forced colors mode reads it, and a browser without that mode never needs it.',
};

const VENDOR = /^::?-(?:webkit|moz)-/;

export const BASELINE = new Set([
  // At-rules.
  // `@container` alone is a size query; a style query is `@container style()` above.
  '@container', '@import', '@keyframes', '@media', '@supports',
  // Pseudo-classes and pseudo-elements. `:global` is CSS modules', not the browser's.
  ':active', ':any-link', ':checked', ':disabled', ':empty', ':enabled', ':first-child', ':focus',
  ':focus-visible', ':focus-within', ':global', ':hover', ':indeterminate', ':is', ':last-child', ':not',
  ':nth-child', ':nth-last-child', ':read-only', ':root', ':where', '::after', '::before', '::marker',
  '::placeholder',
  // Properties.
  '-webkit-box-decoration-break', '-webkit-tap-highlight-color', '-webkit-text-fill-color', 'accent-color',
  'align-content', 'align-items', 'align-self', 'animation', 'animation-direction', 'animation-name',
  'appearance', 'background', 'background-color', 'background-image', 'background-position',
  'background-repeat', 'background-size', 'block-size', 'border', 'border-block-end', 'border-block-end-color',
  'border-block-end-width', 'border-block-start', 'border-bottom', 'border-collapse', 'border-color',
  'border-end-end-radius', 'border-end-start-radius', 'border-inline-end', 'border-inline-end-width',
  'border-inline-start', 'border-inline-width', 'border-radius', 'border-spacing', 'border-start-end-radius',
  'border-start-start-radius', 'border-style', 'border-width', 'bottom', 'box-shadow', 'box-sizing',
  'clip-path', 'color', 'color-scheme', 'column-gap', 'content', 'content-visibility', 'cursor', 'direction', 'display', 'filter', 'flex',
  'flex-basis', 'flex-direction', 'flex-grow', 'flex-shrink', 'flex-wrap', 'font', 'font-family',
  'font-size', 'font-variant-numeric', 'font-weight', 'gap', 'grid-area', 'grid-auto-flow', 'grid-column',
  'grid-row', 'grid-template', 'grid-template-columns', 'grid-template-rows', 'height', 'inset',
  'inset-block', 'inset-block-end', 'inset-block-start', 'inset-inline', 'inset-inline-end',
  'inline-size', 'inset-inline-start', 'isolation', 'justify-content', 'justify-items', 'justify-self', 'left',
  'letter-spacing', 'line-height', 'list-style', 'margin', 'margin-block', 'margin-block-end',
  'margin-block-start', 'margin-inline', 'margin-inline-end', 'margin-inline-start', 'margin-left',
  'margin-top', 'mask', 'max-block-size', 'max-height', 'max-inline-size', 'max-width', 'min-block-size',
  'min-height', 'min-inline-size', 'min-width', 'object-fit', 'opacity', 'order', 'outline', 'outline-color',
  'outline-offset', 'overflow', 'overflow-wrap', 'overflow-x', 'overflow-y', 'overscroll-behavior',
  'padding', 'padding-block', 'padding-block-end', 'padding-block-start', 'padding-bottom', 'padding-inline',
  'padding-inline-end', 'padding-inline-start', 'padding-left', 'padding-right', 'place-items',
  'pointer-events', 'position', 'resize', 'right', 'rotate', 'row-gap', 'scale', 'scroll-padding',
  'scroll-padding-block-end', 'scroll-padding-block-start', 'scroll-padding-inline-end',
  'scroll-padding-inline-start', 'text-align', 'text-decoration', 'text-decoration-color',
  'text-decoration-line', 'text-decoration-thickness', 'text-overflow', 'text-shadow', 'text-transform',
  'text-underline-offset', 'top', 'touch-action', 'transform', 'transform-origin', 'transition',
  'transition-behavior', 'transition-delay', 'transition-duration', 'transition-property', 'transition-timing-function', 'user-select',
  'vertical-align', 'visibility', 'white-space', 'width', 'z-index',
  // Functions and units.
  // `linear()` is the easing function the motion presets' springs write (Chrome 113, Firefox 112, Safari 17.2).
  'calc', 'color-mix', 'conic-gradient', 'cubic-bezier', 'env', 'hsl', 'inset', 'linear', 'linear-gradient', 'max', 'min', 'minmax',
  'oklch', 'radial-gradient', 'repeat', 'rotate', 'saturate', 'steps', 'translatex', 'var', 'lh',
]);

/** How a feature is classed: 'page', 'polish', 'baseline', or undefined when it is not classed yet. */
export function classOf(feature) {
  if (Object.hasOwn(PAGE, feature)) return 'page';
  if (Object.hasOwn(POLISH, feature)) return 'polish';
  if (BASELINE.has(feature) || VENDOR.test(feature)) return 'baseline';
  return undefined;
}

const COLOR_FROM = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*from\s/i;
const UNIT = /(?<![\w-])[+-]?\d*\.?\d+(dvh|dvw|dvi|dvb|svh|svw|lvh|lvw|lh|rlh|cqw|cqh|cqi|cqb|cqmin|cqmax)\b/gi;
const FUNCTION = /(?<![\w-])([a-z][a-z0-9-]*)\(/gi;
const PSEUDO = /::?-?[a-z][a-z-]*/gi;
const STRING = /(['"])(?:\\.|(?!\1).)*\1/g;

function pseudosIn(selector, node, found) {
  // Strings, and then attribute selectors, hold no selectors. Strings go first, so a `]` inside one ends nothing.
  for (const match of selector.replace(STRING, '').replace(/\[[^\]]*\]/g, '').matchAll(PSEUDO)) found(match[0].toLowerCase(), node);
}

/** The index just past the `)` that closes the `(` before `from`, or the text's end. */
function closing(text, from) {
  let depth = 1;
  let i = from;
  for (; i < text.length && depth > 0; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') depth -= 1;
  }
  return i;
}

/** The text inside each `selector(…)` of an @supports condition, with its parentheses balanced. */
function supportsSelectors(params) {
  const clean = params.replace(STRING, '');
  return [...clean.matchAll(/\bselector\(/gi)].map((match) => {
    const start = match.index + match[0].length;
    const end = closing(clean, start);
    return clean.slice(start, clean[end - 1] === ')' ? end - 1 : end);
  });
}

/**
 * The kinds of query in an @container condition, such as `style` and `scroll-state`: each function at the
 * condition's level. A function inside one, such as `var()` in `style(--a: var(--b))`, and a size feature
 * in parentheses, such as `(min-width: calc(20rem + 1px))`, add none. Parentheses that group, as in
 * `(style(--a: 1) and scroll-state(stuck: top))`, are read inside.
 */
function containerQueries(params) {
  const clean = params.replace(STRING, '');
  const kinds = [];
  const read = (text) => {
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] !== '(') continue;
      const end = closing(text, i + 1);
      const name = /([a-z][a-z0-9-]*)$/i.exec(text.slice(0, i))?.[1];
      const body = text.slice(i + 1, end - 1);
      if (name !== undefined && !/^(?:and|or|not)$/i.test(name)) kinds.push(name.toLowerCase());
      else if (!/[:<>=]/.test(body.replace(/\([^()]*\)/g, ''))) read(body);
      i = end - 1;
    }
  };
  read(clean);
  return kinds;
}

/**
 * Calls `found(feature, node)` for every feature a stylesheet root uses. A feature inside a comment or a
 * string isn't one.
 */
export function walkFeatures(root, found) {
  root.walkAtRules((rule) => {
    const name = rule.name.toLowerCase();
    found(`@${name}`, rule);
    // Each kind of container query is its own feature: style(), scroll-state() and the like. A size query has none.
    if (name === 'container') for (const kind of containerQueries(rule.params)) found(`@container ${kind}()`, rule);
    // A selector in a condition is used as much as one in a rule: @scope (.a:has(b)) and @supports selector(:x).
    if (name === 'scope') pseudosIn(rule.params, rule, found);
    if (name === 'supports') for (const selector of supportsSelectors(rule.params)) pseudosIn(selector, rule, found);
  });
  root.walkRules((rule) => pseudosIn(rule.selector, rule, found));
  root.walkDecls((decl) => {
    if (!decl.prop.startsWith('--')) found(decl.prop.toLowerCase(), decl);
    const value = decl.value.replace(STRING, '');
    for (const match of value.matchAll(FUNCTION)) found(match[1].toLowerCase(), decl);
    for (const match of value.matchAll(UNIT)) found(match[1].toLowerCase(), decl);
    if (COLOR_FROM.test(value)) found('relative-color', decl);
  });
}
