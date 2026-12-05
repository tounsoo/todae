// Progress while replicates run, still blinded: per replicate id (random, not its condition) whether it finished,
// its time, turns and cost, its probe score once graded, its judge score once judged, and its file-open list.
// Writes STATUS.md and results/blinded/<id>.json. report.mjs unblinds only after every replicate is judged.
// Usage: node evals/agent-text/ablation/status.mjs --out <dir>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditLog } from './opens.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const BLINDED = path.join(HERE, 'results', 'blinded');
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

const map = read(path.join(out, 'map.json'));
mkdirSync(BLINDED, { recursive: true });
const rows = [];
for (const id of Object.keys(map).sort()) {
  const status = read(path.join(out, 'logs', `${id}.status.json`));
  const log = path.join(out, 'logs', `${id}.jsonl`);
  const grade = read(path.join(out, 'grades', `${id}.json`));
  const judge = read(path.join(out, 'judge', `${id}.json`));
  const audit = existsSync(log) ? auditLog(log, path.join(out, 'runs', id)) : null;
  const row = {
    id,
    task: map[id].task,
    state: status ? 'finished' : existsSync(log) ? 'running' : 'queued',
    minutes: status ? Math.round(status.seconds / 60) : null,
    timedOut: status?.timedOut ?? null,
    turns: audit?.turns ?? null,
    costUsd: audit?.cost ?? null,
    probes: grade?.automated ?? null,
    points: grade?.points ?? null,
    judge: judge ? { correctness: judge.correctness, conventions: judge.conventions, scope_quality: judge.scope_quality } : null,
  };
  rows.push(row);
  if (status) {
    const opens = { read: audit.read, named: audit.named, surfaced: audit.surfaced, skillsCalled: audit.skills, systemPromptSkills: audit.systemPrompt.skills, leaks: audit.leaks };
    writeFileSync(path.join(BLINDED, `${id}.json`), `${JSON.stringify({ ...row, opens }, null, 2)}\n`);
  }
}
const count = (state) => rows.filter((r) => r.state === state).length;
const cell = (value) => (value === null || value === undefined ? '-' : value);
const md = [
  '# Ablation status',
  '',
  `Updated ${new Date().toISOString()}. Finished ${count('finished')} of ${rows.length}, running ${count('running')}, queued ${count('queued')}.`,
  'Rows are by random replicate id; conditions stay hidden until every replicate has a judge score (PREREGISTRATION.md).',
  'Headless `claude` processes, one per replicate, as pre-registered. Once every replicate is judged, results/scorecard.md has the unblinded scores.',
  '',
  '| Replicate | Task | State | Minutes | Turns | Cost USD | Probes | Judge c/c/s |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...rows.map(
    (r) =>
      `| ${r.id} | ${r.task} | ${r.state} | ${cell(r.minutes)} | ${cell(r.turns)} | ${r.costUsd === null ? '-' : r.costUsd.toFixed(2)} | ${cell(r.probes)} | ${r.judge ? `${r.judge.correctness}/${r.judge.conventions}/${r.judge.scope_quality}` : '-'} |`,
  ),
  '',
].join('\n');
writeFileSync(path.join(HERE, 'STATUS.md'), md);
process.stdout.write(md);
