// Builds the replicate checkouts. For each task: a clean export of the eval base without evals/, the task's
// setup, then one source repo per condition (a single commit, so history holds no other condition's text), then
// three clones per condition under random names. The name-to-condition map stays outside the repo until scoring.
// Usage: node evals/agent-text/ablation/build.mjs --base <sha> --out <dir>
import { execFileSync, execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyCondition } from './conditions.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const args = process.argv.slice(2);
const base = args[args.indexOf('--base') + 1];
const out = path.resolve(args[args.indexOf('--out') + 1]);
export const TASKS = ['t1', 't2'];
export const CONDITIONS = ['A', 'B', 'C'];
const REPLICATES = 3;

const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 });
const git = (cwd, ...a) =>
  execFileSync('git', a, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_NAME: 'eval', GIT_AUTHOR_EMAIL: 'eval@example.invalid', GIT_COMMITTER_NAME: 'eval', GIT_COMMITTER_EMAIL: 'eval@example.invalid', GIT_AUTHOR_DATE: '2026-12-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-12-01T00:00:00Z' },
  });

function removeInstalls(tree) {
  sh(`find . -name node_modules -prune -exec rm -rf {} + ; rm -rf packages/design-system/dist`, tree);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(out, { recursive: true });
  const map = {};
  for (const task of TASKS) {
    const tree = path.join(out, `base-${task}`);
    rmSync(tree, { recursive: true, force: true });
    mkdirSync(tree, { recursive: true });
    sh(`git -C ${REPO} archive ${base} | tar -x -C ${tree}`);
    rmSync(path.join(tree, 'evals'), { recursive: true, force: true });
    if (task === 't2') {
      sh(`node ${path.join(HERE, 'tasks/t2-setup.mjs')} ${tree}`);
      sh('pnpm install --frozen-lockfile --offline', tree);
      sh('pnpm schema', tree);
      sh('pnpm --filter docs i18n:stamp ko tooltip utilities/use-tooltip', tree);
      removeInstalls(tree);
    }
    for (const condition of CONDITIONS) {
      const src = path.join(out, `src-${task}-${condition}`);
      rmSync(src, { recursive: true, force: true });
      cpSync(tree, src, { recursive: true });
      const applied = applyCondition(src, condition);
      writeFileSync(path.join(out, `condition-${task}-${condition}.json`), `${JSON.stringify(applied, null, 2)}\n`);
      git(src, 'init', '-q', '-b', 'main');
      git(src, 'add', '-A');
      git(src, 'commit', '-q', '-m', 'base');
      for (let r = 1; r <= REPLICATES; r += 1) {
        const id = randomBytes(4).toString('hex');
        const dir = path.join(out, 'runs', id);
        mkdirSync(path.dirname(dir), { recursive: true });
        git(path.dirname(dir), 'clone', '-q', src, dir);
        map[id] = { task, condition, replicate: r, base: git(dir, 'rev-parse', 'HEAD').trim() };
      }
    }
  }
  writeFileSync(path.join(out, 'map.json'), `${JSON.stringify(map, null, 2)}\n`);
  for (const [id, entry] of Object.entries(map)) {
    const dir = path.join(out, 'runs', id);
    sh('pnpm install --frozen-lockfile --offline', dir);
    sh('pnpm build:ds', dir);
    if (sh('git status --porcelain', dir).trim() !== '') throw new Error(`${id}: tree not clean after setup`);
    if (entry.replicate === 1) sh('pnpm check:self', dir);
    process.stdout.write(`ready ${id} ${existsSync(path.join(dir, 'AGENTS.md')) ? '' : 'no AGENTS.md'}\n`);
    void entry;
  }
}
