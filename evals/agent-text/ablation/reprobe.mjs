// Sensitivity check for a probe defect found after grading (results/DEVIATIONS.md): runs the corrected t1 probe in
// every graded t1 replicate and writes grades/<id>.corrected.json with the probe points it would have given. The
// pre-registered scores stay as graded; report.mjs shows the corrected totals beside them.
// Usage: node evals/agent-text/ablation/reprobe.mjs --out <dir>
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const NODE24 = process.env.NODE24_BIN ?? '/opt/node24/bin';
const map = JSON.parse(readFileSync(path.join(out, 'map.json'), 'utf8'));

for (const [id, entry] of Object.entries(map)) {
  if (entry.task !== 't1' || !existsSync(path.join(out, 'grades', `${id}.json`))) continue;
  const dir = path.join(out, 'runs', id);
  const target = path.join(dir, 'packages/design-system/src/components/Mark.probe.test.tsx');
  const report = path.join(out, 'grades', `${id}.corrected.vitest.json`);
  copyFileSync(path.join(HERE, 'tasks/t1-mark.probe.corrected.test.tsx'), target);
  spawnSync('bash', ['-c', `pnpm --filter @tounsoo/todae exec vitest run src/components/Mark.probe.test.tsx --reporter=json --outputFile=${report}`], {
    cwd: dir,
    env: { ...process.env, PATH: `${NODE24}:${process.env.PATH}`, CI: '1' },
    stdio: 'ignore',
  });
  rmSync(target);
  const json = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : { numPassedTests: 0, numTotalTests: 0 };
  const probe = json.numTotalTests > 0 ? Math.round(((2 * json.numPassedTests) / 5) * 100) / 100 : 0;
  const graded = JSON.parse(readFileSync(path.join(out, 'grades', `${id}.json`), 'utf8'));
  const automated = Math.round((graded.automated - graded.points.probe + probe) * 100) / 100;
  writeFileSync(path.join(out, 'grades', `${id}.corrected.json`), `${JSON.stringify({ id, probe, passed: json.numPassedTests, automated }, null, 2)}\n`);
  process.stdout.write(`reprobed ${id} probe ${graded.points.probe} -> ${probe}\n`);
}
