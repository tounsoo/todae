import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINES, macosEntry, macosOnly, type MacosEntry } from '../../../browser.host';
import { firefoxQuarantine } from './firefox-quarantine';

const repo = join(import.meta.dirname, '../../..');

// A test whose name it.each, describe.each or a template literal builds is not in its file as it is: a
// quoted name holds %s or %i, and a template literal holds ${...}. Each such name, as a matcher for the names
// it gives. Any other name is in the file as it is.
function builtNames(source: string): ((name: string) => boolean)[] {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const quoted = [...source.matchAll(/'((?:\\.|[^'\\\n])*%[sdif](?:\\.|[^'\\\n])*)'/g)].map(([, text]) =>
    escape(text!.replace(/\\(.)/g, '$1')).replace(/%[sdif]/g, '.+'),
  );
  const templates = [...source.matchAll(/`([^`\n]*\$\{[^`\n]*)`/g)].map(([, text]) =>
    text!.split(/\$\{[^}]*\}/).map(escape).join('.+'),
  );
  return [...quoted, ...templates].map((pattern) => {
    const match = new RegExp(`^${pattern}$`);
    return (name: string) => match.test(name);
  });
}

// browser.host.ts at the repo root holds the list; the package's unit tests check it for both apps.
describe('the macOS host list', () => {
  it('skips nothing on Linux or Windows, where CI and most contributors run', () => {
    for (const entry of macosOnly) {
      for (const platform of ['linux', 'win32']) expect(macosEntry(platform, entry.engines[0]!, entry.file, entry.test)).toBeUndefined();
    }
  });

  it('skips an entry only in the engines it names, from the absolute path Vitest gives', () => {
    for (const entry of macosOnly) {
      for (const engine of ENGINES) {
        const found = macosEntry('darwin', engine, join(repo, entry.file), entry.test);
        expect(found === entry).toBe(entry.engines.includes(engine));
      }
    }
    expect(macosEntry('darwin', 'webkit', '/elsewhere/other.browser.test.tsx', macosOnly[0]?.test)).toBeUndefined();
  });

  // firefox-quarantine.ts fails CI's Firefox run when a quarantined test is skipped, so the two lists never share
  // a Firefox test. A quarantined test runs in Firefox on a Mac too, and the quarantine judges it there.
  it('skips no Firefox test that the Firefox quarantine holds', () => {
    const quarantined = new Set(firefoxQuarantine.map((entry) => `packages/design-system/${entry.file} ${entry.test}`));
    const both = macosOnly.filter((entry) => entry.engines.includes('firefox') && quarantined.has(`${entry.file} ${entry.test}`));
    expect(both).toEqual([]);
  });

  // A renamed or deleted test would leave an entry that skips nothing, and hide that the list is stale.
  it('names tests that exist, each once, with a reason', () => {
    const seen = new Set<string>();
    for (const entry of macosOnly) {
      const source = readFileSync(join(repo, entry.file), 'utf8');
      // A name such as 'keeps the dialog\'s own focus' is escaped in the file.
      const unescaped = source.replace(/\\(['"`])/g, '$1');
      const built = builtNames(source);
      for (const name of entry.test.split(' > ')) {
        expect(unescaped.includes(name) || built.some((match) => match(name)), `${entry.file}: ${name}`).toBe(true);
      }
      expect(entry.engines.length).toBeGreaterThan(0);
      expect(entry.reason.trim()).not.toBe('');
      const key = `${entry.file} ${entry.test}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });
});

const PAST_HOST = '6651655a';
const EVENT_CALENDAR_FILE = 'apps/docs/components/demos/EventCalendar.browser.test.tsx';
const EVENT_CALENDAR_TEST = 'month bar polish > circles today on the number and leaves the cell border alone';
const SCROLL_LOCK_FIX =
  "Pass classicScrollbarsOnHost(chromium.executablePath(), { ignoreDefaultArgs: ['--hide-scrollbars'] }) as the scroll-lock instance's launchOptions.";
const PAST_SCROLL_LOCK =
  "name: 'scroll-lock',\n          include: ['test/scrollLock.browser.test.tsx'],\n          provider: playwright({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } }),";
const PAST_DOCS_UNIT = [
  "import { configDefaults, defineConfig } from 'vitest/config';",
  "import { pinTestLocale, testLocaleEnv } from '../../vitest.locale';",
  '',
  'if (process.env.VITEST) pinTestLocale();',
  '',
  'export default defineConfig({',
  "  esbuild: { jsx: 'automatic' },",
  '  test: {',
  '    env: testLocaleEnv,',
  "    setupFiles: ['./test/setup.ts'],",
  '    // Browser tests run under vitest.browser.config.ts.',
  "    exclude: [...configDefaults.exclude, '**/*.browser.test.tsx', 'peek/**'],",
  '  },',
  '});',
  '',
].join('\n');

function scrollLockLaunchProblem(source: string): string | undefined {
  const at = source.indexOf("name: 'scroll-lock'");
  if (at < 0) return `apps/docs/vitest.browser.config.ts has no scroll-lock browser instance. ${SCROLL_LOCK_FIX} macOS overlay scrollbars otherwise take no width, so those tests fail on a Mac while CI passes.`;
  if (!/launchOptions:\s*classicScrollbarsOnHost\(/.test(source.slice(at, at + 1200))) {
    return `The scroll-lock browser launches Chromium without classicScrollbarsOnHost, so macOS overlay scrollbars take no width and those tests fail on a Mac while CI passes. ${SCROLL_LOCK_FIX}`;
  }
  return undefined;
}

function docsHangGuardProblem(source: string): string | undefined {
  const raw = /testTimeout:\s*([0-9_]+)/.exec(source)?.[1];
  const value = raw ? Number(raw.replaceAll('_', '')) : 0;
  if (value >= 60_000) return undefined;
  return "apps/docs/vitest.config.ts sets no 60s testTimeout. Docs unit tests that read every page, pageMetadata included, time out on a busy Mac at Vitest's 5s default while CI passes. Set testTimeout: 60_000 as a hang guard.";
}

function eventCalendarSkipProblem(entries: readonly MacosEntry[]): string | undefined {
  const found = entries.some((entry) => entry.file === EVENT_CALENDAR_FILE && entry.test === EVENT_CALENDAR_TEST && entry.engines.includes('chromium'));
  if (found) return undefined;
  return `${EVENT_CALENDAR_FILE} > ${EVENT_CALENDAR_TEST} is not skipped on macOS Chromium. CoreText's fractional line heights fail that 1px check on a Mac while CI passes. Add it to macosOnly for chromium, with the font-metrics reason.`;
}

type Shown = { status: 'present'; text: string } | { status: 'missing' } | { status: 'absent' };

function showAt(rev: string, file: string): Shown {
  const result = spawnSync('git', ['show', `${rev}:${file}`], { cwd: repo, encoding: 'utf8' });
  if (result.status === 0) return { status: 'present', text: result.stdout };
  const err = result.stderr ?? '';
  if (/exists on disk, but not in|does not exist in/.test(err)) return { status: 'missing' };
  return { status: 'absent' };
}

const pastDocsUnit = showAt(PAST_HOST, 'apps/docs/vitest.config.ts');

describe('the host failures #523 hit at 6651655a', () => {
  it('rejects that commit: overlay scrollbars, no EventCalendar skip, and no docs hang guard', () => {
    expect(scrollLockLaunchProblem(PAST_SCROLL_LOCK)).toMatch(/classicScrollbarsOnHost/);
    expect(docsHangGuardProblem(PAST_DOCS_UNIT)).toMatch(/testTimeout: 60_000/);
    expect(eventCalendarSkipProblem([])).toMatch(/macosOnly/);
  });

  it.skipIf(pastDocsUnit.status === 'absent')('matches the files at 6651655a', () => {
    expect(pastDocsUnit.status).toBe('present');
    if (pastDocsUnit.status !== 'present') return;
    expect(pastDocsUnit.text).toBe(PAST_DOCS_UNIT);
    expect(docsHangGuardProblem(pastDocsUnit.text)).toMatch(/testTimeout: 60_000/);

    const browser = showAt(PAST_HOST, 'apps/docs/vitest.browser.config.ts');
    expect(browser.status).toBe('present');
    if (browser.status !== 'present') return;
    expect(browser.text).toContain(PAST_SCROLL_LOCK);
    expect(scrollLockLaunchProblem(browser.text)).toMatch(/classicScrollbarsOnHost/);

    const calendar = showAt(PAST_HOST, EVENT_CALENDAR_FILE);
    expect(calendar.status).toBe('present');
    if (calendar.status !== 'present') return;
    for (const name of EVENT_CALENDAR_TEST.split(' > ')) expect(calendar.text).toContain(`'${name}'`);
    expect(showAt(PAST_HOST, 'browser.host.ts').status).toBe('missing');
  });

  it('accepts the current scroll-lock launch, the EventCalendar skip, and the docs hang guard', () => {
    expect(scrollLockLaunchProblem(readFileSync(join(repo, 'apps/docs/vitest.browser.config.ts'), 'utf8'))).toBeUndefined();
    expect(docsHangGuardProblem(readFileSync(join(repo, 'apps/docs/vitest.config.ts'), 'utf8'))).toBeUndefined();
    expect(eventCalendarSkipProblem(macosOnly)).toBeUndefined();
  });
});
