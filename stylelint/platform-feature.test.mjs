import assert from 'node:assert/strict';
import { test } from 'node:test';
import stylelint from 'stylelint';
import projectConfig from '../stylelint.config.mjs';
import { PAGE, classOf, walkFeatures } from './platform-features.mjs';

const ruleName = 'todae/platform-feature';
const file = 'packages/design-system/src/components/Button.module.css';

const config = {
  plugins: ['./stylelint/platform-feature.mjs'],
  rules: { [ruleName]: [true, { severity: 'warning' }] },
};

async function lint(code) {
  const result = await stylelint.lint({ code, codeFilename: file, config });
  const report = result.results[0];
  assert.equal(report.errored, false);
  return report.warnings.map((warning) => {
    assert.equal(warning.rule, ruleName);
    const match = warning.text.match(/^Unexpected unclassed CSS feature "([^"]+)"/);
    assert.ok(match, warning.text);
    return match[1];
  });
}

test('classed features pass, whichever class they are in', async () => {
  const good = `@layer todae.components {
    .a:has(> .b):focus-visible { position-anchor: --a; color: hsl(from var(--x) h s l / 50%); block-size: 100dvh; }
    .a::-webkit-slider-thumb { interpolate-size: allow-keywords; }
    @supports (clip-path: shape(from 0 0, line to 1px 0)) { .c { clip-path: shape(from 0 0, line to 1px 0); } }
    .d[data-x=':nope'] { content: 'color: lab(from red l a b)'; }
  }`;
  assert.deepEqual(await lint(good), []);
});

// #538 before review round 1: Button's press scale used a container style query, and /platform
// (en and ko) didn't list it. Reconstructed from Button.module.css at 96d6b4b47b. Before #538 merged,
// this rule failed that sheet with "@container" and "@container style()". The merge classed the style
// query PAGE, so it now passes here, and scripts/docs-claims.mjs requires its /platform bullet.
const PRESS_SCALE_538 = `.root:active:not(:disabled) {
  @media (prefers-reduced-motion: no-preference) {
    @container not style(--todae-button-motion-press-scale: 1) {
      scale: var(--_press-scale);
    }
  }
}`;

test('the press scale sheet from #538 uses a container style query, which is classed PAGE', async () => {
  const features = [];
  const collect = stylelint.createPlugin('test/collect', () => (root) => walkFeatures(root, (feature) => features.push(feature)));
  await stylelint.lint({ code: PRESS_SCALE_538, codeFilename: file, config: { plugins: [collect], rules: { 'test/collect': true } } });
  assert.ok(features.includes('@container style()'), features.join(' '));
  assert.equal(classOf('@container style()'), 'page');
  assert.equal(PAGE['@container style()'], 'https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries');
  assert.deepEqual(await lint(PRESS_SCALE_538), []);
});

test('a container query form no one classed yet fails', async () => {
  assert.deepEqual(await lint(PRESS_SCALE_538.replace('not style(--todae-button-motion-press-scale: 1)', 'scroll-state(stuck: top)')), ['@container scroll-state()']);
});

test('a new property, pseudo-class, function or unit needs a class', async () => {
  assert.deepEqual(await lint('.a:user-invalid { text-box: trim-both cap alphabetic; inline-size: 10cqi; inset: if(style(--x): 1px); }'), [
    ':user-invalid',
    'text-box',
    'cqi',
    'if',
    'style',
  ]);
});

test('a string inside an attribute selector holds no pseudo-class, and case and digits are read', async () => {
  assert.deepEqual(await lint('.a[data-x="a]b:user-invalid"] { block-size: 100DVH; inline-size: 10CQI; rotate: atan2(1px, 2px); }'), [
    'cqi',
    'atan2',
  ]);
});

test('an @supports selector() with nested parentheses is read whole', async () => {
  assert.deepEqual(await lint('@supports selector(:is(:has(:user-invalid))) { .a { color: red; } }'), [':user-invalid']);
});

test('a container query names its kinds, not the functions inside them or a size feature', async () => {
  assert.deepEqual(await lint('@container style(--a: var(--b)) { .x { color: red; } }'), []);
  assert.deepEqual(await lint('@container (min-width: calc(20rem + 1px)) { .x { color: red; } }'), []);
  assert.deepEqual(await lint('@container style(--x: "foo()") { .x { color: red; } }'), []);
  assert.deepEqual(await lint('@container style(--x: ")foo(") { .x { color: red; } }'), []);
  assert.deepEqual(await lint('@container card (style(--a: 1) and scroll-state(stuck: top)) { .x { color: red; } }'), ['@container scroll-state()']);
});

test('strings in an @supports condition end no selector() and start none', async () => {
  assert.deepEqual(await lint('@supports selector(.a[data-x=")"] :user-invalid) { .a { color: red; } }'), [':user-invalid']);
  assert.deepEqual(await lint('@supports (content: "selector(:user-invalid)") { .a { color: red; } }'), []);
});

test('a signed length still names its unit', async () => {
  assert.deepEqual(await lint('.a { top: -10cqi; inset-block-start: +5cqb; }'), ['cqi', 'cqb']);
});

test('a selector in an @supports or @scope condition counts', async () => {
  assert.deepEqual(await lint('@supports selector(:user-invalid) { .a { color: red; } } @scope (.b:user-valid) { .c { color: red; } }'), [
    ':user-invalid',
    ':user-valid',
  ]);
});

test('the message names the manifest and both pages', async () => {
  const result = await stylelint.lint({ code: '.a { text-box: trim-both; }', codeFilename: file, config });
  const [warning] = result.results[0].warnings;
  assert.match(warning.text, /stylelint\/platform-features\.mjs/);
  assert.match(warning.text, /apps\/docs\/app\/\(en\)\/platform\/page\.mdx/);
  assert.match(warning.text, /apps\/docs\/app\/ko\/platform\/page\.mdx/);
});

test('the project config enables the rule as an error', () => {
  assert.ok(projectConfig.plugins.includes('./stylelint/platform-feature.mjs'));
  assert.deepEqual(projectConfig.rules[ruleName], [true, { severity: 'error' }]);
});
