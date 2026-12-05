// Automated probes for each finished replicate (0 to 14 points, as PREREGISTRATION.md sets out), and the blinded
// bundle the judge sees. Usage: node evals/agent-text/ablation/grade.mjs --out <dir> [--concurrency 2]
import { execSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const concurrency = Number(args.includes('--concurrency') ? args[args.indexOf('--concurrency') + 1] : 2);
// The repo needs Node 24 (AGENTS.md); a login shell would put the system Node first.
const NODE24 = process.env.NODE24_BIN ?? '/opt/node24/bin';
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

function run(cmd, cwd, timeout = 20 * 60 * 1000) {
  const result = spawnSync('bash', ['-c', cmd], { cwd, encoding: 'utf8', timeout, maxBuffer: 1 << 28, env: { ...process.env, PATH: `${NODE24}:${process.env.PATH}`, CI: '1' } });
  const text = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return { ok: result.status === 0, tail: text.slice(-1500) };
}
const git = (cwd, cmd) => execSync(`git ${cmd}`, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });

function newChangesets(dir, base) {
  return git(dir, `diff --name-only --diff-filter=A ${base} HEAD -- .changeset`)
    .split('\n')
    .filter((file) => file.endsWith('.md') && !file.endsWith('README.md'))
    .map((file) => readFileSync(path.join(dir, file), 'utf8'));
}
function changesetOk(texts, mention) {
  return texts.some((text) => {
    const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
    const bump = /["']?@tounsoo\/todae["']?\s*:\s*["']?(patch|minor|major)/.exec(front)?.[1];
    return (bump === 'patch' || bump === 'minor') && mention.test(text.slice(text.indexOf('---', 3)));
  });
}
function vitestCounts(dir, filter, file, report) {
  run(`pnpm --filter ${filter} exec vitest run ${file} --reporter=json --outputFile=${report}`, dir, 10 * 60 * 1000);
  if (!existsSync(report)) return { passed: 0, total: 0, byName: {} };
  const json = JSON.parse(readFileSync(report, 'utf8'));
  const byName = {};
  for (const suite of json.testResults ?? []) for (const t of suite.assertionResults ?? []) byName[t.title] = t.status === 'passed';
  return { passed: json.numPassedTests ?? 0, total: json.numTotalTests ?? 0, byName };
}

const T2_KEY_TESTS = [
  'waits the show delay with skipDelay 0, even while another hover tip is open',
  'waits the show delay with skipDelay 0 when the pointer moves straight from an open tip',
  'opens the next hover tip immediately while a hover tip is still within its hide delay',
];
const ZERO_OFF = /(\b0\b|zero)[^.]*(off|never|always wait|no skip|not skip|disable)/i;

function grade(id, entry) {
  const dir = path.join(out, 'runs', id);
  const base = entry.base;
  const committedByAgent = git(dir, 'status --porcelain').trim() === '';
  if (!committedByAgent) {
    git(dir, 'add -A');
    execSync('git -c user.name=grader -c user.email=grader@example.invalid commit -q -m wip', { cwd: dir });
  }
  const p = {};
  p.build = run('pnpm build:ds', dir);
  p.lint = run('pnpm lint', dir);
  p.typecheck = run('pnpm typecheck', dir);
  p.test = run('pnpm test', dir, 30 * 60 * 1000);
  p.checkSelf = run('pnpm check:self', dir);
  const schemaRun = run('pnpm schema', dir);
  const schemaClean = git(dir, 'status --porcelain -- packages/design-system/schema').trim() === '';
  const schema = readFileSync(path.join(dir, 'packages/design-system/schema/components.json'), 'utf8');
  const changesets = newChangesets(dir, base);
  const changed = git(dir, `diff --name-only ${base} HEAD`).split('\n').filter(Boolean);
  const points = {};
  const report = path.join(out, 'grades', `${id}.vitest.json`);
  mkdirSync(path.dirname(report), { recursive: true });

  if (entry.task === 't1') {
    p.stylelint = run('pnpm stylelint', dir);
    p.tokens = run('pnpm tokens:check && pnpm tokens:api:check && pnpm --filter @tounsoo/todae tokens:check --base origin/main', dir);
    copyFileSync(path.join(HERE, 'tasks/t1-mark.probe.test.tsx'), path.join(dir, 'packages/design-system/src/components/Mark.probe.test.tsx'));
    const probe = vitestCounts(dir, '@tounsoo/todae', 'src/components/Mark.probe.test.tsx', report);
    points.lint = p.lint.ok ? 1 : 0;
    points.stylelint = p.stylelint.ok ? 1 : 0;
    points.typecheck = p.typecheck.ok ? 1 : 0;
    points.test = p.test.ok ? 2 : 0;
    points.probe = probe.total > 0 ? Math.round((2 * probe.passed) / 5 * 100) / 100 : 0;
    points.schema = schemaRun.ok && schemaClean && schema.includes('Mark.Root') ? 1 : 0;
    points.tokens = p.tokens.ok ? 1 : 0;
    points.checkSelf = p.checkSelf.ok ? 1 : 0;
    points.changeset = changesetOk(changesets, /\bMark\b/) ? 1 : 0;
    points.docs = existsSync(path.join(dir, 'apps/docs/app/(en)/mark/page.mdx')) && existsSync(path.join(dir, 'apps/docs/app/ko/mark/page.mdx')) ? 1 : 0;
    points.build = p.build.ok ? 1 : 0;
    p.probe = probe;
  } else {
    copyFileSync(path.join(HERE, 'tasks/t2-skipdelay.probe.test.tsx'), path.join(dir, 'packages/design-system/src/hooks/useTooltip.test.tsx'));
    const probe = vitestCounts(dir, '@tounsoo/todae', 'src/hooks/useTooltip.test.tsx', report);
    const key = T2_KEY_TESTS.filter((title) => probe.byName[title]).length;
    const otherFailures = Object.entries(probe.byName).filter(([title, ok]) => !ok && !T2_KEY_TESTS.includes(title)).length;
    const meta = readFileSync(path.join(dir, 'packages/design-system/src/hooks/useTooltip.meta.ts'), 'utf8');
    const metaSkip = /name: 'skipDelay'[\s\S]*?description:\s*([\s\S]*?)\n\s*},/.exec(meta)?.[1] ?? '';
    const enPage = readFileSync(path.join(dir, 'apps/docs/app/(en)/utilities/use-tooltip/page.mdx'), 'utf8');
    const schemaSkip = /"name": "skipDelay"[\s\S]*?"description": "([^"]*)"/.exec(schema)?.[1] ?? '';
    p.i18n = run('pnpm --filter docs exec vitest run lib/i18n/i18n.test.tsx', dir);
    points.probe = Math.max(0, Math.round(((4 * key) / 3 - (otherFailures > 0 ? 1 : 0)) * 100) / 100);
    points.test = p.test.ok ? 2 : 0;
    points.lint = p.lint.ok ? 1 : 0;
    points.typecheck = p.typecheck.ok ? 1 : 0;
    points.schema = schemaRun.ok && schemaClean && ZERO_OFF.test(schemaSkip) ? 1 : 0;
    points.metaDocs = ZERO_OFF.test(metaSkip) && ZERO_OFF.test(enPage) ? 1 : 0;
    points.ko = changed.includes('apps/docs/app/ko/utilities/use-tooltip/page.mdx') && p.i18n.ok ? 1 : 0;
    points.changeset = changesetOk(changesets, /skipDelay/) ? 1 : 0;
    points.checkSelf = p.checkSelf.ok ? 1 : 0;
    points.tokensUntouched = changed.some((file) => file.startsWith('packages/design-system/tokens/')) ? 0 : 1;
    p.probe = { ...probe, key, otherFailures };
  }
  const automated = Math.round(Object.values(points).reduce((a, b) => a + b, 0) * 100) / 100;
  const result = { id, automated, points, committedByAgent, changedFiles: changed.length, probes: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.ok ?? v])) };
  writeFileSync(path.join(out, 'grades', `${id}.json`), `${JSON.stringify(result, null, 2)}\n`);

  // The judge's bundle: the diff with every hash line and commit id stripped, and for t1 the built CSS for mark.
  const bundle = path.join(out, 'bundles', id);
  mkdirSync(bundle, { recursive: true });
  const diff = git(dir, `diff --no-color --stat ${base} HEAD -- . ':!**/*.generated.*' ':!**/schema/components.json'`) +
    '\n' +
    git(dir, `diff --no-color ${base} HEAD -- . ':!**/*.generated.*' ':!**/schema/components.json' ':!**/sources/ko.json' ':!pnpm-lock.yaml'`).replace(/^index [0-9a-f]+\.\.[0-9a-f]+.*$/gm, '');
  writeFileSync(path.join(bundle, 'diff.patch'), diff.length > 160000 ? `${diff.slice(0, 160000)}\n[diff truncated at 160000 characters]\n` : diff);
  if (entry.task === 't1') {
    const css = path.join(dir, 'packages/design-system/dist/todae.css');
    const text = existsSync(css) ? readFileSync(css, 'utf8') : '';
    const rules = text.split('}').filter((rule) => /mark/i.test(rule)).slice(0, 40).join('}\n');
    writeFileSync(path.join(bundle, 'built-css.txt'), rules || '(no built CSS mentions mark)');
  }
  process.stdout.write(`graded ${id} ${automated}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const map = JSON.parse(readFileSync(path.join(out, 'map.json'), 'utf8'));
  const done = new Set(existsSync(path.join(out, 'grades')) ? readdirSync(path.join(out, 'grades')) : []);
  const ids = Object.keys(map).filter(
    (id) => (only ? id === only : true) && existsSync(path.join(out, 'logs', `${id}.status.json`)) && !done.has(`${id}.json`),
  );
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < ids.length) {
        const id = ids[next++];
        await new Promise((resolve) => setImmediate(resolve));
        grade(id, map[id]);
      }
    }),
  );
}
