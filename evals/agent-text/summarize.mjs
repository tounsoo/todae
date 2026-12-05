// Writes evals/agent-text/inventory/summary.md from the classified claims (taken on 57ef6b6) and the current
// byte counts. Claim bytes are the classifier's estimates, so the class shares are approximate; file bytes are exact.
// Usage: node evals/agent-text/summarize.mjs [--before <json from scope.mjs --json>]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure } from './scope.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CLAIMS = path.join(HERE, 'inventory/claims');
const before = JSON.parse(readFileSync(path.join(HERE, 'inventory/before.json'), 'utf8'));
// 45d5bbbe: the branch head before Ben's strict call (Dec 5 2026) deleted what the first pass kept for him.
const preStrict = JSON.parse(readFileSync(path.join(HERE, 'inventory/pre-strict.json'), 'utf8'));
const after = measure(ROOT);

const files = {};
const totals = { restates: 0, enforceable: 0, judgment: 0 };
let enforcedAlready = 0;
let claimCount = 0;
for (const name of readdirSync(CLAIMS).sort()) {
  const chunk = JSON.parse(readFileSync(path.join(CLAIMS, name), 'utf8'));
  const row = (files[chunk.file] ??= { claims: 0, restates: 0, enforceable: 0, judgment: 0 });
  for (const claim of chunk.claims ?? []) {
    claimCount += 1;
    row.claims += 1;
    row[claim.class] += claim.bytes ?? 0;
    totals[claim.class] += claim.bytes ?? 0;
    if (claim.class === 'enforceable' && claim.enforced_by) enforcedAlready += claim.bytes ?? 0;
  }
}
const sum = totals.restates + totals.enforceable + totals.judgment;
const pct = (n) => `${Math.round((100 * n) / sum)}%`;
const afterBytes = Object.fromEntries(after.rows.map((r) => [r.file, r.bytes]));
const preStrictBytes = Object.fromEntries(preStrict.rows.map((r) => [r.file, r.bytes]));
const less = (from) => `${Math.round((100 * (from.bytes - after.bytes)) / from.bytes)}% less`;
const lines = [
  '# Inventory of agent-facing text',
  '',
  `Before (57ef6b6): ${before.files} files, ${before.bytes} bytes. Before the strict call (45d5bbbe): ${preStrict.files} files, ${preStrict.bytes} bytes. After (this branch): ${after.files} files, ${after.bytes} bytes (${less(before)} than 57ef6b6, ${less(preStrict)} than 45d5bbbe).`,
  '',
  `${claimCount} claims, classed by a separate model (Sonnet, read-only tools) on 57ef6b6: restates code, types, CI or another doc ${pct(totals.restates)}, mechanically enforceable ${pct(totals.enforceable)} (of which ${Math.round((100 * enforcedAlready) / totals.enforceable)}% a check already enforced), irreducible judgment ${pct(totals.judgment)}, by estimated claim bytes. The per-claim records are in \`claims/\`.`,
  '',
  '| File | Bytes before | Bytes at 45d5bbbe | Bytes after | Claims | Restates | Enforceable | Judgment |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...before.rows.map((r) => {
    const f = files[r.file] ?? { claims: 0, restates: 0, enforceable: 0, judgment: 0 };
    const s = f.restates + f.enforceable + f.judgment || 1;
    const share = (n) => `${Math.round((100 * n) / s)}%`;
    return `| \`${r.file}\` | ${r.bytes} | ${preStrictBytes[r.file] ?? 'deleted'} | ${afterBytes[r.file] ?? 'deleted'} | ${f.claims} | ${share(f.restates)} | ${share(f.enforceable)} | ${share(f.judgment)} |`;
  }),
  ...preStrict.rows
    .filter((r) => !before.rows.some((b) => b.file === r.file))
    .map((r) => `| \`${r.file}\` | new | ${r.bytes} | ${afterBytes[r.file] ?? 'deleted'} | | | | |`),
  '',
];
writeFileSync(path.join(HERE, 'inventory/summary.md'), lines.join('\n'));
process.stdout.write(lines.slice(0, 5).join('\n') + '\n');
