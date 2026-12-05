// Maps the blinded scores back to conditions, applies the pre-registered prune rule and writes the results the
// repo keeps: scores.json, file-opens.json and scorecard.md under evals/agent-text/ablation/results/.
// Usage: node evals/agent-text/ablation/report.mjs --out <dir>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentDocFiles } from '../../../scripts/agent-docs.mjs';
import { auditLog } from './opens.mjs';
import { removedFiles } from './conditions.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const RESULTS = path.join(HERE, 'results');
const r2 = (value) => Math.round(value * 100) / 100;
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? null : sorted[Math.floor(sorted.length / 2)];
};

export function decide(medians) {
  const verdict = (larger, smaller) => {
    const deltas = ['t1', 't2'].map((task) => r2(medians[task][larger] - medians[task][smaller]));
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
    const correctedFile = path.join(out, 'grades', `${id}.corrected.json`);
    const corrected = existsSync(correctedFile) ? JSON.parse(readFileSync(correctedFile, 'utf8')) : null;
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
      // Sensitivity check only (DEVIATIONS.md): the total with the corrected t1 probe. The decision uses `total`.
      correctedTotal: Math.round(((corrected?.automated ?? grade.automated) + judged) * 100) / 100,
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
  const mediansOf = (key) => {
    const result = {};
    for (const task of ['t1', 't2']) {
      result[task] = {};
      for (const condition of ['A', 'B', 'C']) result[task][condition] = median(rows.filter((r) => r.task === task && r.condition === condition).map((r) => r[key]));
    }
    return result;
  };
  const medians = mediansOf('total');
  const decision = decide(medians);
  const correctedMedians = mediansOf('correctedTotal');
  const correctedDecision = decide(correctedMedians);
  writeFileSync(
    path.join(RESULTS, 'scores.json'),
    `${JSON.stringify({ medians, decision, sensitivity: { medians: correctedMedians, decision: correctedDecision }, rows }, null, 2)}\n`,
  );
  writeFileSync(path.join(RESULTS, 'file-opens.json'), `${JSON.stringify(opens, null, 2)}\n`);
  // Never opened: an agent doc that no replicate read in a condition that had it. A full-text (A) checkout lists
  // the docs; a doc counts as read when a read list names it by path or, for the root files, by name, or when the
  // replicate called the skill it belongs to.
  const fullTree = path.join(out, 'runs', Object.keys(map).find((id) => map[id].condition === 'A'));
  const had = (doc, condition) => condition === 'A' || !removedFiles(fullTree, condition).includes(doc);
  const neverOpened = agentDocFiles(fullTree).filter((doc) =>
    rows.every(
      (r) =>
        !had(doc, r.condition) ||
        !(
          opens[r.replicate].read.some((name) => doc === name || doc.endsWith(`/${name}`) || name === doc.split('/')[0]) ||
          // A Skill call loads the skill's SKILL.md.
          opens[r.replicate].skillsCalled.some((name) => doc === `.claude/skills/${name}/SKILL.md`)
        ),
    ),
  );
  const line = (r) =>
    `| ${r.replicate} | ${r.automated} | ${r.judge.correctness ?? '-'}/${r.judge.conventions ?? '-'}/${r.judge.scope_quality ?? '-'} | **${r.total}** | ${r.correctedTotal} | ${Math.round(r.seconds / 60)} | ${r.costUsd === null ? '-' : r.costUsd.toFixed(2)} | ${r.leaks.length} |`;
  const md = [
    '# Scorecard',
    '',
    '| Task | A median | B median | C median | A−B | B−C |',
    '| --- | --- | --- | --- | --- | --- |',
    ...['t1', 't2'].map((t) => `| ${t} | ${medians[t].A} | ${medians[t].B} | ${medians[t].C} | ${r2(medians[t].A - medians[t].B)} | ${r2(medians[t].B - medians[t].C)} |`),
    '',
    `Process set (A−B): ${decision.process.keep ? 'kept' : 'fails the rule'} (deltas ${decision.process.deltas.join(', ')}).`,
    `Domain set (B−C): ${decision.domain.keep ? 'kept' : 'fails the rule'} (deltas ${decision.domain.deltas.join(', ')}).`,
    '',
    'Sensitivity check with the corrected t1 probe (DEVIATIONS.md); the decision above uses the pre-registered scores:',
    '',
    '| Task | A median | B median | C median | A−B | B−C |',
    '| --- | --- | --- | --- | --- | --- |',
    ...['t1', 't2'].map(
      (t) =>
        `| ${t} | ${correctedMedians[t].A} | ${correctedMedians[t].B} | ${correctedMedians[t].C} | ${r2(correctedMedians[t].A - correctedMedians[t].B)} | ${r2(correctedMedians[t].B - correctedMedians[t].C)} |`,
    ),
    '',
    `Process set: ${correctedDecision.process.keep ? 'kept' : 'fails the rule'}; domain set: ${correctedDecision.domain.keep ? 'kept' : 'fails the rule'}.`,
    '',
    `Never opened by any replicate that had them (${neverOpened.length}): ${neverOpened.map((doc) => `\`${doc}\``).join(', ')}.`,
    '',
    't1 probes add up to 13, not 14 (DEVIATIONS.md), so a t1 total is out of 19.',
    '',
    '| Replicate | Probes | Judge c/c/s | Total | Corrected total | Minutes | Cost USD | Leaks |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(line),
    '',
  ].join('\n');
  writeFileSync(path.join(RESULTS, 'scorecard.md'), md);
  process.stdout.write(md);
  if (!existsSync(path.join(RESULTS, 'judge-prompt.md'))) writeFileSync(path.join(RESULTS, 'judge-prompt.md'), readFileSync(path.join(HERE, 'judge-prompt.md')));
}
