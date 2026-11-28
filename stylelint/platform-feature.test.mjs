import assert from 'node:assert/strict';
import { test } from 'node:test';
import stylelint from 'stylelint';
import projectConfig from '../stylelint.config.mjs';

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
    .a:has(> .b):focus-visible { anchor-name: --a; color: hsl(from var(--x) h s l / 50%); block-size: 100dvh; }
    .a::-webkit-slider-thumb { interpolate-size: allow-keywords; }
    @supports (clip-path: shape(from 0 0, line to 1px 0)) { .c { clip-path: shape(from 0 0, line to 1px 0); } }
    .d[data-x=':nope'] { content: 'color: lab(from red l a b)'; }
  }`;
  assert.deepEqual(await lint(good), []);
});

// #538 before review round 1: Button's press scale used a container style query, and /platform
// (en and ko) didn't list it. Reconstructed from Button.module.css at 96d6b4b47b.
test('the press scale sheet from #538 names its container style query', async () => {
  const pressScale = `.root:active:not(:disabled) {
    @media (prefers-reduced-motion: no-preference) {
      @container not style(--todae-button-motion-press-scale: 1) {
        scale: var(--_press-scale);
      }
    }
  }`;
  assert.deepEqual(await lint(pressScale), ['@container', '@container style()']);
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
