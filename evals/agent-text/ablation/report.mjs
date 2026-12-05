// Maps the blinded scores back to conditions, applies the pre-registered prune rule and writes the results the
// repo keeps: scores.json, file-opens.json and scorecard.md under evals/agent-text/ablation/results/.
// Usage: node evals/agent-text/ablation/report.mjs --out <dir>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditLog } from './opens.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const RESULTS = path.join(HERE, 'results');
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)];
};

export function decide(medians) {
  const verdict = (larger, smaller) => {
    const deltas = ['t1', 't2'].map((task) => medians[task][larger] - medians[task][smaller]);
    const keep = deltas.some((d) => d >= 2) && deltas.every((d) => d > -2);
    return { deltas, keep };
  };
  return { process: verdict('A', 'B'), domain: verdict('B', 'C') };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const map = JSON.parse(readFileSync(path.join(out, 'map.json'), 'utf8'));
  mkdirSync(RESULTS, { recursive: true });
  const rows = [];
  const opens = {};
  for (const [id, entry] of Object.entries(map)) {
    const grade = JSON.parse(readFileSync(path.join(out, 'grades', `${id}.json`), 'utf8'));
    const judge = JSON.parse(readFileSync(path.join(out, 'judge', `${id}.json`), 'utf8'));
    const status = JSON.parse(readFileSync(path.join(out, 'logs', `${id}.status.json`), 'utf8'));
    const judged = (judge.correctness ?? 0) + (judge.conventions ?? 0) + (judge.scope_quality ?? 0);
    const audit = auditLog(path.join(out, 'logs', `${id}.jsonl`), path.join(out, 'runs', id));
    rows.push({
      replicate: `${entry.task}-${entry.condition}${entry.replicate}`,
      task: entry.task,
      condition: entry.condition,
      blindId: id,
      judgeLabel: judge.label,
      automated: grade.automated,
      points: grade.points,
      judge: { correctness: judge.correctness, conventions: judge.conventions, scope_quality: judge.scope_quality, notes: judge.notes },
      total: Math.round((grade.automated + judged) * 100) / 100,
      seconds: status.seconds,
      timedOut: status.timedOut,
      committedByAgent: grade.committedByAgent,
      costUsd: audit.cost,
      turns: audit.turns,
      leaks: audit.leaks,
    });
    opens[`${entry.task}-${entry.condition}${entry.replicate}`] = {
      systemPromptSkills: audit.systemPrompt.skills,
      autoLoaded: audit.systemPrompt.autoLoaded,
      read: audit.read,
      named: audit.named,
      surfaced: audit.surfaced,
      skillsCalled: audit.skills,
      toolCalls: audit.toolCalls,
      leaks: audit.leaks,
    };
  }
  rows.sort((a, b) => a.replicate.localeCompare(b.replicate));
  const medians = {};
  for (const task of ['t1', 't2']) {
    medians[task] = {};
    for (const condition of ['A', 'B', 'C']) medians[task][condition] = median(rows.filter((r) => r.task === task && r.condition === condition).map((r) => r.total));
  }
  const decision = decide(medians);
  writeFileSync(path.join(RESULTS, 'scores.json'), `${JSON.stringify({ medians, decision, rows }, null, 2)}\n`);
  writeFileSync(path.join(RESULTS, 'file-opens.json'), `${JSON.stringify(opens, null, 2)}\n`);
  const line = (r) =>
    `| ${r.replicate} | ${r.automated} | ${r.judge.correctness ?? '-'}/${r.judge.conventions ?? '-'}/${r.judge.scope_quality ?? '-'} | **${r.total}** | ${Math.round(r.seconds / 60)} | ${r.costUsd === null ? '-' : r.costUsd.toFixed(2)} | ${r.leaks.length} |`;
  const md = [
    '# Scorecard',
    '',
    '| Task | A median | B median | C median | A−B | B−C |',
    '| --- | --- | --- | --- | --- | --- |',
    ...['t1', 't2'].map((t) => `| ${t} | ${medians[t].A} | ${medians[t].B} | ${medians[t].C} | ${medians[t].A - medians[t].B} | ${medians[t].B - medians[t].C} |`),
    '',
    `Process set (A−B): ${decision.process.keep ? 'kept' : 'fails the rule'} (deltas ${decision.process.deltas.join(', ')}).`,
    `Domain set (B−C): ${decision.domain.keep ? 'kept' : 'fails the rule'} (deltas ${decision.domain.deltas.join(', ')}).`,
    '',
    '| Replicate | Probes /14 | Judge c/c/s | Total /20 | Minutes | Cost USD | Leaks |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(line),
    '',
  ].join('\n');
  writeFileSync(path.join(RESULTS, 'scorecard.md'), md);
  process.stdout.write(md);
  if (!existsSync(path.join(RESULTS, 'judge-prompt.md'))) writeFileSync(path.join(RESULTS, 'judge-prompt.md'), readFileSync(path.join(HERE, 'judge-prompt.md')));
}
