// Claims the docs make about the code, checked against the code. `pnpm check:self` runs it, so a change to
// Markdown alone runs it too.
//
// - Token names: a code span that starts with a token root, such as `button.base.motion.press.scale`, names
//   a path a theme sets (tokens.generated.json), a group of them, or the end of one (`border.pressed` after
//   `togglegroup.item`). A `--todae-*` name is a variable tokens.generated.css declares, which also holds the
//   shared names a modifier writes, such as `--todae-button-bg-default`; those have no dotted path a theme
//   can set. ARCHITECTURE.md and docs/decisions may also name a token that
//   packages/design-system/tokens/api-approved-removals.json removed.
// - Temporal lists: the READMEs' "read the global Temporal" sentence and /platform's Temporal bullet name
//   the exports packages/design-system/scripts/temporal-exports.ts finds, no more and no fewer.
// - Platform page: each CSS feature stylelint/platform-features.mjs classes PAGE, and a sheet uses, has a
//   bullet with its link on /platform, in English and Korean. An entry no sheet uses is stale.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import stylelint from 'stylelint';
import { PAGE, POLISH, classOf, walkFeatures } from '../stylelint/platform-features.mjs';

export const TOKENS_FILE = 'packages/design-system/tokens/tokens.generated.json';
const TOKENS_CSS = 'packages/design-system/src/styles/tokens.generated.css';
const REMOVALS_FILE = 'packages/design-system/tokens/api-approved-removals.json';
const TEMPORAL_SCRIPT = 'packages/design-system/scripts/temporal-exports.ts';
const PLATFORM_PAGES = { en: 'apps/docs/app/(en)/platform/page.mdx', ko: 'apps/docs/app/ko/platform/page.mdx' };
const READMES = ['README.md', 'packages/design-system/README.md'];
// Where each /platform page's Temporal bullet turns from what holds a value to what throws without it.
const WITHOUT_IT = { en: 'Without it', ko: '없으면' };

// Code spans that start with a token root but name something else, each with why.
const NOT_TOKENS = new Map([
  ['selection.value', "useSelection's value"],
  ['message.metadata', 'an A2UI message field'],
  ['field.disabled', "useField's return value"],
  ['text.size.*', 'ARCHITECTURE.md says there is no such ladder'],
  ['avatar.group.*', 'ARCHITECTURE.md says these tokens are gone'],
  ['--todae-a-b-c', "CONTRIBUTING.md and GLOSSARY.md show a path's CSS variable"],
]);

const FILE_EXTENSION = /\.(?:[cm]?[jt]sx?|css|json|mdx?|ya?ml|sh|html)$/;
const TOKEN_SPAN = /^[a-z][a-z0-9-]*(?:\.(?:[a-z0-9-]+|\*|\{[a-z0-9-]+(?:,\s*[a-z0-9-]+)*\}))+$/;
const CSS_VAR = /(?<![\w-])--todae-[A-Za-z0-9_-]*[A-Za-z0-9_]-?\*?(?![\w-])/g;
// A code span: a run of backticks, its text, and a run of the same length (CommonMark).
const CODE_SPAN = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g;

/** The Markdown and MDX files whose words the docs check reads, as repo paths. */
function docFiles(root) {
  const files = [];
  const walk = (dir, filter) => {
    const full = path.join(root, dir);
    if (!existsSync(full)) return;
    for (const entry of readdirSync(full, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.next')) continue;
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (dir !== '') walk(rel, filter);
      } else if (filter(entry.name)) files.push(rel);
    }
  };
  const markdown = (name) => /\.mdx?$/.test(name) && name !== 'CHANGELOG.md';
  walk('', markdown);
  for (const dir of ['docs', 'apps/docs/app', '.changeset']) walk(dir, markdown);
  for (const parent of ['packages', 'examples']) {
    if (!existsSync(path.join(root, parent))) continue;
    for (const entry of readdirSync(path.join(root, parent), { withFileTypes: true })) {
      if (entry.isDirectory() && existsSync(path.join(root, parent, entry.name, 'README.md'))) files.push(`${parent}/${entry.name}/README.md`);
    }
  }
  return files.sort();
}

const isHistory = (file) => file === 'ARCHITECTURE.md' || file.startsWith('docs/decisions/');

function readJson(root, file, fallback) {
  const full = path.join(root, file);
  return existsSync(full) ? JSON.parse(readFileSync(full, 'utf8')) : fallback;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

/** The text with fenced code blocks blanked, so line numbers stay. A fence closes on a run of its own
 * character at least as long as the one that opened it. */
function withoutFences(text) {
  const lines = text.split('\n');
  let fence = null;
  return lines
    .map((line) => {
      const marker = /^[ \t]*(`{3,}|~{3,})/.exec(line)?.[1];
      if (fence === null) {
        // A backtick fence's info string has no backtick, so ```a``` opens nothing.
        if (marker === undefined || (marker[0] === '`' && line.slice(line.indexOf(marker) + marker.length).includes('`'))) return line;
        fence = marker;
        return '';
      }
      if (marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = null;
      return '';
    })
    .join('\n');
}

const escape = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/** A regex for the paths a span names: itself, a group under it, or a path that ends with it. */
function spanPattern(span) {
  const body = span
    .split('.')
    .map((segment) => (segment === '*' ? '[^.]+(?:\\.[^.]+)*' : escape(segment)))
    .join('\\.');
  return new RegExp(`^(?:${body}(?:\\.[^.]+)*|(?:[^.]+\\.)+${body})$`);
}

function expandBraces(span) {
  const match = /\{([^}]+)\}/.exec(span);
  if (!match) return [span];
  return match[1].split(',').flatMap((alt) => expandBraces(span.slice(0, match.index) + alt.trim() + span.slice(match.index + match[0].length)));
}

/** The closest real path: the shortest that holds the span's segments in order, else the nearest by edits. */
function suggest(span, paths) {
  const want = span.split('.');
  const holds = paths
    .filter((p) => {
      const have = p.split('.');
      let i = 0;
      for (const segment of have) if (segment === want[i]) i += 1;
      return i === want.length && have[0] === want[0];
    })
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
  if (holds[0]) return holds[0];
  let best;
  let bestScore = Infinity;
  for (const p of paths) {
    if (p.split('.')[0] !== want[0]) continue;
    const score = distance(span, p);
    if (score < bestScore) [best, bestScore] = [p, score];
  }
  return best;
}

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const next = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = next;
    }
  }
  return row[b.length];
}

/** Every token path or `--todae-*` name the docs give that no token has. */
export function checkTokenNames(root) {
  const tokens = readJson(root, TOKENS_FILE, { tokens: [] }).tokens;
  const paths = [...new Set(tokens.map((t) => t.path))].sort();
  if (paths.length === 0) return [];
  const cssFile = path.join(root, TOKENS_CSS);
  const declared = existsSync(cssFile) ? [...readFileSync(cssFile, 'utf8').matchAll(/(--todae-[a-z0-9-]+)\s*:/g)].map((m) => m[1]) : [];
  const vars = [...new Set([...tokens.map((t) => t.cssVar), ...declared])].sort();
  const removed = readJson(root, REMOVALS_FILE, { removals: [] }).removals.map((r) => r.path);
  const roots = new Set(paths.map((p) => p.split('.')[0]));
  const where = `Token paths are in ${TOKENS_FILE}.`;
  const problems = [];
  for (const file of docFiles(root)) {
    const text = withoutFences(readFileSync(path.join(root, file), 'utf8'));
    for (const match of text.matchAll(CODE_SPAN)) {
      const raw = match[2];
      // CommonMark strips one space from each end when both ends have one.
      const span = raw.length > 2 && raw.startsWith(' ') && raw.endsWith(' ') ? raw.slice(1, -1) : raw;
      if (!TOKEN_SPAN.test(span) || !roots.has(span.split('.')[0]) || FILE_EXTENSION.test(span) || NOT_TOKENS.has(span)) continue;
      const known = (list) => expandBraces(span).every((alt) => list.some((p) => spanPattern(alt).test(p)));
      if (known(paths) || (isHistory(file) && known(removed))) continue;
      const near = suggest(span.replace(/\.\*$/, ''), paths);
      const shared = `--todae-${span.replaceAll('.', '-')}`;
      const read = vars.includes(shared)
        ? ` A theme can't set it: components read \`${shared}\`, which a modifier writes, so name that variable for what components read.`
        : '';
      problems.push(`${file}:${lineAt(text, match.index)}: \`${span}\` is not a token.${near ? ` Did you mean \`${near}\`?` : ''}${read} ${where}`);
    }
    for (const match of text.matchAll(CSS_VAR)) {
      const name = match[0];
      if (NOT_TOKENS.has(name)) continue;
      const stem = name.replace(/\*$/, '');
      const ok = stem !== name || stem.endsWith('-') ? vars.some((v) => v.startsWith(stem)) : vars.includes(name);
      if (ok) continue;
      const near = suggest(stem.slice('--todae-'.length).replaceAll('-', '.'), paths.map((p) => p.replaceAll('-', '.')));
      const nearVar = near && vars.find((v) => v === `--todae-${near.replaceAll('.', '-')}`);
      problems.push(`${file}:${lineAt(text, match.index)}: \`${name}\` is no token's CSS variable.${nearVar ? ` Did you mean \`${nearVar}\`?` : ''} ${where}`);
    }
  }
  return problems;
}

/** Which exports hold or read Temporal, and every export name, from the code. */
export async function readTemporalFacts(root) {
  const scripts = path.join(root, 'packages/design-system/scripts');
  const { temporalExports } = await import(pathToFileURL(path.join(root, TEMPORAL_SCRIPT)).href);
  const { loadMetas } = await import(pathToFileURL(path.join(scripts, 'meta-types.ts')).href);
  const metas = await loadMetas();
  return { ...temporalExports(metas), names: metas.map((m) => m.name).sort() };
}

const WORD = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;

/** The export names a text gives. `Calendar` names every `Calendar.*` part. */
function namedIn(text, known) {
  return new Set([...text.matchAll(WORD)].map((m) => m[0]).filter((word) => known.has(word)));
}

const covers = (named, name) => named.has(name) || named.has(name.split('.')[0]);

/** What is wrong with one list: the expected names it leaves out, and the names it gives that aren't expected. */
function compare(text, expected, known) {
  const named = namedIn(text, known);
  const missing = expected.filter((name) => !covers(named, name));
  const extra = [...named].filter((n) => !expected.some((e) => e === n || e.startsWith(`${n}.`))).sort();
  return { missing, extra };
}

const notFound = (file) =>
  `${file}: not found, so its claims can't be compared with the code. Restore it, or move its path in scripts/docs-claims.mjs.`;

/** The READMEs' and /platform's lists of exports that need Temporal, against the code. */
export function checkTemporalLists(root, facts) {
  const known = new Set(facts.names.flatMap((name) => [name, name.split('.')[0]]));
  const fix = `${TEMPORAL_SCRIPT} reads them from the code.`;
  const problems = [];
  for (const file of READMES) {
    const full = path.join(root, file);
    if (!existsSync(full)) {
      problems.push(notFound(file));
      continue;
    }
    const lines = readFileSync(full, 'utf8').split('\n');
    const index = lines.findIndex((line) => /\bread the global\b/.test(line) && /Temporal/.test(line));
    if (index < 0) {
      problems.push(`${file}: no sentence that says which exports "read the global Temporal". Keep one, so the check can compare it with the code.`);
      continue;
    }
    const line = lines[index];
    const end = line.search(/\bread the global\b/);
    // The sentence starts after the last stop that a capital, code or a link follows, so "e.g. " doesn't end it.
    const start = Math.max(0, ...[...line.slice(0, end).matchAll(/[.;]\s+(?=[A-Z`[])/g)].map((m) => m.index + m[0].length));
    const { missing, extra } = compare(line.slice(start, end), facts.reads, known);
    const at = `${file}:${index + 1}:`;
    if (missing.length > 0) problems.push(`${at} the list of exports that read the global Temporal leaves out ${missing.join(', ')}. ${fix}`);
    for (const name of extra) problems.push(`${at} the list of exports that read the global Temporal names ${name}, which reads no Temporal. ${fix}`);
  }
  for (const [locale, file] of Object.entries(PLATFORM_PAGES)) {
    const full = path.join(root, file);
    if (!existsSync(full)) {
      problems.push(notFound(file));
      continue;
    }
    const lines = readFileSync(full, 'utf8').split('\n');
    const index = lines.findIndex((line) => line.startsWith('- **[Temporal]('));
    if (index < 0) {
      problems.push(`${file}: no "- **[Temporal](" bullet. Keep one, so the check can compare it with the code.`);
      continue;
    }
    const line = lines[index];
    const split = line.indexOf(WITHOUT_IT[locale]);
    const at = `${file}:${index + 1}:`;
    if (split < 0) {
      problems.push(`${at} the Temporal bullet has no "${WITHOUT_IT[locale]}" part. Say what throws without Temporal.`);
      continue;
    }
    const values = compare(line.slice(0, split), facts.values, known);
    if (values.missing.length > 0) problems.push(`${at} the Temporal bullet leaves out ${values.missing.join(', ')}, whose API holds a Temporal value. ${fix}`);
    for (const name of values.extra) problems.push(`${at} the Temporal bullet names ${name}, whose API holds no Temporal value. ${fix}`);
    // The Field inputs read Temporal too, and the bullet covers them as "a typed input". Every other function
    // must be named, and every other component by its namespace or one of its parts, such as `Calendar.Root`.
    const without = line.slice(split);
    const named = [...without.matchAll(WORD)].map((m) => m[0]);
    const required = [...new Set(facts.reads.filter((name) => !name.startsWith('Field.')).map((name) => name.split('.')[0]))];
    const readers = new Set(facts.reads);
    // A part counts only when it is one that reads Temporal, so a typo such as `Calendar.Roots` doesn't.
    const missing = required.filter((name) => !named.some((word) => word === name || (readers.has(word) && word.startsWith(`${name}.`))));
    const reads = compare(without, facts.reads, known);
    if (missing.length > 0) problems.push(`${at} the Temporal bullet's "Without it" part leaves out ${missing.join(', ')}, which read the global Temporal. ${fix}`);
    for (const name of reads.extra) problems.push(`${at} the Temporal bullet's "Without it" part names ${name}, which reads no Temporal. ${fix}`);
  }
  return problems;
}

/** The features the design system's sheets use, as stylelint/platform-features.mjs names them. */
export async function usedFeatures(root) {
  const used = new Set();
  const collect = stylelint.createPlugin('todae/collect-platform-features', () => (sheet) => {
    walkFeatures(sheet, (feature) => used.add(feature));
  });
  const configFile = path.join(root, 'stylelint.config.mjs');
  const { default: config } = existsSync(configFile) ? await import(pathToFileURL(configFile).href) : { default: {} };
  await stylelint.lint({
    cwd: root,
    files: ['packages/design-system/src/**/*.css'],
    allowEmptyInput: true,
    // The generated token sheet counts: its relative colors are on /platform too.
    config: {
      plugins: [collect],
      rules: { 'todae/collect-platform-features': true },
      ignoreFiles: (config.ignoreFiles ?? []).filter((glob) => !glob.includes('generated')),
    },
  });
  return used;
}

/** /platform against the features the sheets use. */
export function checkPlatformPage(root, used, page = PAGE, polish = POLISH) {
  const problems = [];
  // Stylelint skips the generated token sheet, so its unclassed features fail here.
  for (const feature of [...used].sort()) {
    if (classOf(feature) === undefined && !Object.hasOwn(page, feature) && !Object.hasOwn(polish, feature)) {
      problems.push(
        `stylelint/platform-features.mjs: a sheet uses ${feature}, which it doesn't class. Class it PAGE, POLISH or BASELINE, as todae/platform-feature's error says.`,
      );
    }
  }
  for (const file of Object.values(PLATFORM_PAGES)) {
    const full = path.join(root, file);
    if (!existsSync(full)) {
      problems.push(notFound(file));
      continue;
    }
    // A bullet is a list line, so a link in a comment or in prose doesn't stand in for one.
    const bullets = readFileSync(full, 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('- '));
    const byLink = new Map();
    for (const feature of [...used].sort()) {
      const link = page[feature];
      if (link === undefined) continue;
      byLink.set(link, [...(byLink.get(link) ?? []), feature]);
    }
    for (const [link, features] of byLink) {
      if (bullets.some((line) => line.includes(`](${link})`))) continue;
      problems.push(
        `${file}: no bullet links ${link}, which the sheets use for ${features.join(', ')}. Add one that says what uses it and what happens without it, or class the feature POLISH or BASELINE in stylelint/platform-features.mjs.`,
      );
    }
  }
  for (const feature of [...Object.keys(page), ...Object.keys(polish)].sort()) {
    if (used.has(feature)) continue;
    problems.push(`stylelint/platform-features.mjs: no sheet uses ${feature} any more. Remove it, and its /platform bullet when no other feature links there.`);
  }
  return problems;
}

/** Every docs claim this module checks, against the checkout at root. */
export async function checkDocClaims(root) {
  return [
    ...checkTokenNames(root),
    ...checkTemporalLists(root, await readTemporalFacts(root)),
    ...checkPlatformPage(root, await usedFeatures(root)),
  ];
}
