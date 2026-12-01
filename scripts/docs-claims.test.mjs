import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PAGE } from '../stylelint/platform-features.mjs';
import { checkDocClaims, checkPlatformPage, checkTemporalLists, checkTokenNames, readTemporalFacts } from './docs-claims.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [];
let facts;

before(async () => {
  facts = await readTemporalFacts(repoRoot);
});

after(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempRepo(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'docs-claims-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, typeof text === 'string' ? text : JSON.stringify(text));
  }
  return dir;
}

// A temp repo holds only the files a test is about; the pages it leaves out are reported as not found.
const supplied = (problems) => problems.filter((p) => !p.includes(': not found,'));

const TOKENS = 'packages/design-system/tokens/tokens.generated.json';
const REMOVALS = 'packages/design-system/tokens/api-approved-removals.json';
const TOKENS_CSS = 'packages/design-system/src/styles/tokens.generated.css';
const tokens = (...paths) => ({
  version: 1,
  tokens: paths.map((p) => ({ path: p, cssVar: `--todae-${p.replaceAll('.', '-')}` })),
});
const removals = (...paths) => ({ version: 1, removals: paths.map((p) => ({ path: p, approved: 'test' })) });

describe('checkDocClaims on this checkout', () => {
  it('finds every token, Temporal list and platform feature the docs name', async () => {
    assert.deepEqual(await checkDocClaims(repoRoot), []);
  });
});

describe('token names', () => {
  // #538 before Neon round 1 (96d6b4b47b): the Button page and the changeset named the token by its CSS
  // variable's words instead of its path, button.base.motion.press.scale.
  const BUTTON_538 =
    'Hover fades the colors over `control.motion.duration`, and a press changes them at once. A brand can also shrink a pressed button with `button.motion.press.scale`, such as `0.97`. It is 1 by default, so a button holds still.\n';
  const CHANGESET_538 =
    "---\n'@tounsoo/todae': patch\n---\n\nAdd `button.motion.press.scale`, an opt-in press scale for `Button.Root` that is 1 by default.\n";
  const pressTokens = tokens('button.base.motion.press.scale', 'control.motion.duration', 'control.motion.easing');

  it('names the past mistake from #538 and the path to use', () => {
    const root = tempRepo({
      [TOKENS]: pressTokens,
      // The base slot group's shared name, as tokens.generated.css declared it at 96d6b4b47b.
      [TOKENS_CSS]: ':root { --todae-button-motion-press-scale: var(--todae-button-base-motion-press-scale); }\n',
      'apps/docs/app/(en)/button/page.mdx': BUTTON_538,
      '.changeset/button-press-scale.md': CHANGESET_538,
    });
    const message =
      "`button.motion.press.scale` is not a token. Did you mean `button.base.motion.press.scale`? A theme can't set it: components read `--todae-button-motion-press-scale`, which a modifier writes, so name that variable for what components read. Token paths are in packages/design-system/tokens/tokens.generated.json.";
    assert.deepEqual(checkTokenNames(root), [`.changeset/button-press-scale.md:5: ${message}`, `apps/docs/app/(en)/button/page.mdx:1: ${message}`]);
  });

  it('passes the fixed text', () => {
    const root = tempRepo({
      [TOKENS]: pressTokens,
      'apps/docs/app/(en)/button/page.mdx': BUTTON_538.replace('button.motion', 'button.base.motion'),
    });
    assert.deepEqual(checkTokenNames(root), []);
  });

  it('takes a group, a wildcard, a suffix after its root is named, and a file name', () => {
    const root = tempRepo({
      [TOKENS]: tokens('alert.motion.duration.enter', 'togglegroup.item.border.pressed', 'popover.bg'),
      'README.md': '`alert.motion`, `alert.motion.*`, `alert.motion.*.enter`, `border.pressed`, `popover.ts` and `--todae-alert-motion-*`.\n',
    });
    assert.deepEqual(checkTokenNames(root), []);
  });

  it('takes no span from the middle of a path, and reads no code block', () => {
    const root = tempRepo({
      [TOKENS]: tokens('popover.motion.duration.enter', 'motion.easing.enter'),
      'README.md': '`popover.motion.duration` and `motion.duration.enter` are fine, `motion.duration` alone is not.\n\n````md\n```\n`popover.nope`\n```\n````\n`popover.after`\n',
    });
    assert.deepEqual(
      checkTokenNames(root).map((p) => p.split(' is not')[0]),
      ['README.md:1: `motion.duration`', 'README.md:8: `popover.after`'],
    );
  });

  it('reads code spans of any backtick run, and no fence from a line with backticks after it', () => {
    const root = tempRepo({
      [TOKENS]: tokens('button.base.icon.size'),
      'README.md': '```inline``` starts a line\n`button.nope`\n`` `button.nope1` `` and `button.nope2`\n',
    });
    assert.deepEqual(
      checkTokenNames(root).map((p) => p.split(' is not')[0]),
      ['README.md:2: `button.nope`', 'README.md:3: `button.nope2`'],
    );
  });

  it('reads a CSS variable whole, whatever its case', () => {
    const root = tempRepo({
      [TOKENS]: tokens('button.base.icon.size'),
      'README.md': '`--todae-button-base-icon-size_bogus` and `--todae-Button-Bogus`, not `--todae-button-base-icon-size`.\n',
    });
    assert.deepEqual(
      checkTokenNames(root).map((p) => p.split(' is no')[0]),
      ['README.md:1: `--todae-button-base-icon-size_bogus`', 'README.md:1: `--todae-Button-Bogus`'],
    );
  });

  it('flags a CSS variable the token sheet does not declare, and takes a shared one it does', () => {
    const root = tempRepo({
      [TOKENS]: tokens('button.base.icon.size', 'button.primary.bg.default'),
      [TOKENS_CSS]: '[data-button-variant] { --todae-button-bg-default: var(--todae-button-primary-bg-default); }\n',
      'ARCHITECTURE.md': 'Reads `--todae-button-bg-default` and `--todae-button-icon-size`.\n',
    });
    assert.deepEqual(checkTokenNames(root), [
      'ARCHITECTURE.md:1: `--todae-button-icon-size` is no token\'s CSS variable. Did you mean `--todae-button-base-icon-size`? Token paths are in packages/design-system/tokens/tokens.generated.json.',
    ]);
  });

  it('lets history name a removed token, but not a docs page', () => {
    const text = '`toast.enter-offset` was renamed `toast.motion.offset`.\n';
    const root = tempRepo({
      [TOKENS]: tokens('toast.motion.offset'),
      [REMOVALS]: removals('toast.enter-offset'),
      'ARCHITECTURE.md': text,
      'docs/decisions/0013-motion.md': text,
      'apps/docs/app/(en)/toast/page.mdx': text,
    });
    assert.deepEqual(checkTokenNames(root), [
      'apps/docs/app/(en)/toast/page.mdx:1: `toast.enter-offset` is not a token. Did you mean `toast.motion.offset`? Token paths are in packages/design-system/tokens/tokens.generated.json.',
    ]);
  });
});

describe('Temporal lists', () => {
  const link = 'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Temporal';
  // 981e50ff^: both READMEs left formatRelativeTime out, and the package README hid the inputs behind
  // "the date and time pickers".
  const ROOT_README_981 = `Calendar, \`Field.DateInput\`, \`Field.DateRangeInput\`, \`Field.TimeInput\`, \`Field.DateTimeInput\`, \`timeOptions\`, \`parseDate\`, \`parseDateRange\`, \`parseTime\` and \`parseDateTime\` read the global [Temporal](${link}) object. Todae ships no Temporal polyfill.\n`;
  const PKG_README_981 =
    'Todae uses current browser features. Calendar, the date and time pickers, `parseDate`, `parseDateRange`, `parseTime` and `parseDateTime` read the global `Temporal` object; to support a browser without it, install a Temporal polyfill globally.\n';
  // bc1daea1^: formatRelativeTime was in, formatDateRange still out, on the READMEs and in /platform's throws.
  const ROOT_README_BC1 = ROOT_README_981.replace('`parseTime` and `parseDateTime`', '`parseTime`, `parseDateTime` and `formatRelativeTime`');
  const PLATFORM_EN_BC1 = `- **[Temporal](${link})**: the values of \`Calendar\`, \`Field.DateInput\`, \`Field.DateRangeInput\`, \`Field.TimeInput\` and \`Field.DateTimeInput\`, and of \`formatDate\`, \`parseDate\`, \`formatDateRange\`, \`parseDateRange\`, \`formatTime\`, \`parseTime\`, \`formatDateTime\`, \`parseDateTime\`, \`formatRelativeTime\` and \`timeOptions\`. Without it, unless the app loads a Temporal polyfill: \`Calendar.Root\` throws when it renders, \`timeOptions\` throws, \`formatRelativeTime\` throws when the two times are an hour or more apart, and \`parseDate\`, \`parseDateRange\`, \`parseTime\` and \`parseDateTime\` can throw, and so can a typed input when it reads its text.\n`;
  const PLATFORM_KO_BC1 = `- **[Temporal](${link})**: \`Calendar\`, \`Field.DateInput\`, \`Field.DateRangeInput\`, \`Field.TimeInput\`, \`Field.DateTimeInput\`의 값과 \`formatDate\`, \`parseDate\`, \`formatDateRange\`, \`parseDateRange\`, \`formatTime\`, \`parseTime\`, \`formatDateTime\`, \`parseDateTime\`, \`formatRelativeTime\`, \`timeOptions\`. 없으면, 앱이 Temporal 폴리필을 불러오지 않는 한: \`Calendar.Root\`는 렌더링할 때, \`timeOptions\`는 호출할 때, \`formatRelativeTime\`은 두 시각이 한 시간 이상 떨어져 있을 때 예외가 발생하고, \`parseDate\`, \`parseDateRange\`, \`parseTime\`, \`parseDateTime\`과, 텍스트를 읽는 입력 파트는 예외가 발생할 수 있습니다.\n`;

  it('reads exactly the exports the code reads Temporal in', () => {
    // From the code at this check: the README list, which 981e50ff and bc1daea1 settled. A part that only
    // renders beside a Temporal part, such as Field.Icon next to Field.DateInput, is not on it.
    assert.deepEqual(facts.reads, [
      'Calendar.Grid', 'Calendar.Root', 'Field.DateInput', 'Field.DateRangeInput', 'Field.DateTimeInput', 'Field.TimeInput',
      'formatDateRange', 'formatRelativeTime', 'parseDate', 'parseDateRange', 'parseDateTime', 'parseTime', 'timeOptions',
    ]);
  });

  it('reads the exports from the code', () => {
    // Known from the code as of this check: these read the global at run time, and Message.Time only takes a value.
    assert.ok(facts.reads.includes('formatDateRange') && facts.reads.includes('formatRelativeTime'));
    assert.ok(facts.values.includes('Message.Time') && !facts.reads.includes('Message.Time'));
    assert.ok(facts.values.includes('formatDate') && !facts.reads.includes('formatDate'));
  });

  it('names what 981e50ff fixed', () => {
    const root = tempRepo({ 'README.md': ROOT_README_981, 'packages/design-system/README.md': PKG_README_981 });
    assert.deepEqual(supplied(checkTemporalLists(root, facts)), [
      'README.md:1: the list of exports that read the global Temporal leaves out formatDateRange, formatRelativeTime. packages/design-system/scripts/temporal-exports.ts reads them from the code.',
      'packages/design-system/README.md:1: the list of exports that read the global Temporal leaves out Field.DateInput, Field.DateRangeInput, Field.DateTimeInput, Field.TimeInput, formatDateRange, formatRelativeTime, timeOptions. packages/design-system/scripts/temporal-exports.ts reads them from the code.',
    ]);
  });

  it('names what bc1daea1 fixed', () => {
    const root = tempRepo({
      'README.md': ROOT_README_BC1,
      'apps/docs/app/(en)/platform/page.mdx': PLATFORM_EN_BC1,
      'apps/docs/app/ko/platform/page.mdx': PLATFORM_KO_BC1,
    });
    const problems = checkTemporalLists(root, facts);
    assert.ok(problems.includes('README.md:1: the list of exports that read the global Temporal leaves out formatDateRange. packages/design-system/scripts/temporal-exports.ts reads them from the code.'), problems.join('\n'));
    assert.ok(problems.some((p) => p.startsWith("apps/docs/app/(en)/platform/page.mdx:1: the Temporal bullet's \"Without it\" part leaves out formatDateRange,")), problems.join('\n'));
    assert.ok(problems.some((p) => p.startsWith("apps/docs/app/ko/platform/page.mdx:1: the Temporal bullet's \"Without it\" part leaves out formatDateRange,")), problems.join('\n'));
  });

  it('keeps a list whole across "e.g."', () => {
    const root = tempRepo({ 'README.md': ROOT_README_BC1.replace('Calendar, ', 'Calendar (e.g. its grid), ').replace('`timeOptions`', '`timeOptions`, `formatDateRange`') });
    assert.deepEqual(supplied(checkTemporalLists(root, facts)), []);
  });

  it('wants Calendar in the "Without it" part', () => {
    const root = tempRepo({
      'apps/docs/app/(en)/platform/page.mdx': PLATFORM_EN_BC1.replace('`Calendar.Root` throws when it renders, ', ''),
    });
    assert.ok(checkTemporalLists(root, facts).some((p) => /"Without it" part leaves out Calendar, formatDateRange,/.test(p)));
  });

  it('takes no typo of a part for its namespace in the "Without it" part', () => {
    const root = tempRepo({
      'apps/docs/app/(en)/platform/page.mdx': PLATFORM_EN_BC1.replace('`Calendar.Root` throws', '`Calendar.Roots` throws'),
    });
    assert.ok(checkTemporalLists(root, facts).some((p) => /"Without it" part leaves out Calendar,/.test(p)));
  });

  it('reports a README or /platform page it can no longer find', () => {
    const root = tempRepo({ 'README.md': ROOT_README_BC1.replace('`parseDateRange`', '`parseDateRange`, `formatDateRange`') });
    assert.deepEqual(checkTemporalLists(root, facts), [
      "packages/design-system/README.md: not found, so its claims can't be compared with the code. Restore it, or move its path in scripts/docs-claims.mjs.",
      "apps/docs/app/(en)/platform/page.mdx: not found, so its claims can't be compared with the code. Restore it, or move its path in scripts/docs-claims.mjs.",
      "apps/docs/app/ko/platform/page.mdx: not found, so its claims can't be compared with the code. Restore it, or move its path in scripts/docs-claims.mjs.",
    ]);
  });

  it('flags a name that reads no Temporal', () => {
    const root = tempRepo({ 'README.md': ROOT_README_BC1.replace('`timeOptions`', '`timeOptions`, `formatNumber`') });
    assert.ok(checkTemporalLists(root, facts).some((p) => p.includes('names formatNumber, which reads no Temporal')));
  });

  it('fails when a list it checks is gone', () => {
    const root = tempRepo({ 'README.md': 'Nothing here.\n' });
    assert.deepEqual(supplied(checkTemporalLists(root, facts)), [
      'README.md: no sentence that says which exports "read the global Temporal". Keep one, so the check can compare it with the code.',
    ]);
  });
});

describe('platform page', () => {
  const used = new Set(['@layer', '@container style()', ':hover']);
  const page = { ...PAGE, '@container style()': 'https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries' };
  // 96d6b4b47b: the press scale's style query had no bullet on /platform, en or ko.
  const PLATFORM_538 = '- **[Cascade layers](https://developer.mozilla.org/docs/Web/CSS/@layer)**: ordering Todae\'s layers.\n';

  it('names the bullet #538 left out, on each page', () => {
    const root = tempRepo({ 'apps/docs/app/(en)/platform/page.mdx': PLATFORM_538, 'apps/docs/app/ko/platform/page.mdx': PLATFORM_538 });
    assert.deepEqual(checkPlatformPage(root, used, page).filter((p) => p.startsWith('apps/')), [
      'apps/docs/app/(en)/platform/page.mdx: no bullet links https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries, which the sheets use for @container style(). Add one that says what uses it and what happens without it, or class the feature POLISH or BASELINE in stylelint/platform-features.mjs.',
      'apps/docs/app/ko/platform/page.mdx: no bullet links https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries, which the sheets use for @container style(). Add one that says what uses it and what happens without it, or class the feature POLISH or BASELINE in stylelint/platform-features.mjs.',
    ]);
  });

  it('takes no link in a comment or in prose for a bullet', () => {
    const style = '[Container style queries](https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries)';
    const root = tempRepo({
      'apps/docs/app/(en)/platform/page.mdx': `${PLATFORM_538}{/* - **${style}**: x. */}\n`,
      'apps/docs/app/ko/platform/page.mdx': `${PLATFORM_538}See ${style}.\n`,
    });
    assert.equal(checkPlatformPage(root, used, page).filter((p) => p.includes('no bullet links')).length, 2);
  });

  it('flags a feature no class covers, as in the generated token sheet stylelint skips', () => {
    const root = tempRepo({ 'apps/docs/app/(en)/platform/page.mdx': PLATFORM_538, 'apps/docs/app/ko/platform/page.mdx': PLATFORM_538 });
    assert.ok(
      checkPlatformPage(root, new Set(['@layer', 'light-dark']), page).includes(
        "stylelint/platform-features.mjs: a sheet uses light-dark, which it doesn't class. Class it PAGE, POLISH or BASELINE, as todae/platform-feature's error says.",
      ),
    );
  });

  it('flags a manifest entry no sheet uses', () => {
    const both = PLATFORM_538 + '- **[Container style queries](https://developer.mozilla.org/docs/Web/CSS/@container#container_style_queries)**: x.\n';
    const root = tempRepo({ 'apps/docs/app/(en)/platform/page.mdx': both, 'apps/docs/app/ko/platform/page.mdx': both });
    const problems = checkPlatformPage(root, used, page);
    assert.ok(problems.includes('stylelint/platform-features.mjs: no sheet uses :has any more. Remove it, and its /platform bullet when no other feature links there.'), problems.join('\n'));
    assert.ok(!problems.some((p) => p.includes('@container')), problems.join('\n'));
  });
});
