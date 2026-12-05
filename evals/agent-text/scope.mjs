// Measures the agent-facing docs that scripts/agent-docs.mjs lists. User-facing pages (READMEs on npm, the docs
// site, changelogs) are out of scope.
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { agentDocFiles } from '../../scripts/agent-docs.mjs';

export { agentDocFiles as agentFacingFiles };

export function measure(root) {
  const rows = agentDocFiles(root).map((file) => ({ file, bytes: statSync(path.join(root, file)).size }));
  return { files: rows.length, bytes: rows.reduce((sum, row) => sum + row.bytes, 0), rows };
}

export function read(root, file) {
  return readFileSync(path.join(root, file), 'utf8');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = measure(process.argv[2] ?? process.cwd());
  if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else {
    for (const row of result.rows) process.stdout.write(`${String(row.bytes).padStart(8)}  ${row.file}\n`);
    process.stdout.write(`${String(result.bytes).padStart(8)}  total (${result.files} files)\n`);
  }
}
