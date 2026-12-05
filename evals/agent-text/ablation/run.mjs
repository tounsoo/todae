// Runs each replicate as its own headless `claude -p` process in its own checkout, with a fresh config dir and
// without the GitHub tokens or the parent session's extra CLAUDE.md directories. Saves the stream-json log
// outside the repo. Usage: node evals/agent-text/ablation/run.mjs --out <dir> [--concurrency 3]
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const concurrency = Number(args.includes('--concurrency') ? args[args.indexOf('--concurrency') + 1] : 3);
export const MODEL = 'claude-opus-5-5';
const TIMEOUT_MS = 75 * 60 * 1000;
const PROMPTS = {
  t1: readFileSync(path.join(HERE, 'tasks/t1-mark.prompt.md'), 'utf8'),
  t2: readFileSync(path.join(HERE, 'tasks/t2-skipdelay.prompt.md'), 'utf8'),
};
const STRIP = ['CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD', 'CLAUDE_ADDITIONAL_DIRECTORIES', 'GH_TOKEN', 'GITHUB_TOKEN', 'CLOUDSDK_AUTH_ACCESS_TOKEN'];

function runOne(id, entry) {
  return new Promise((resolve) => {
    const dir = path.join(out, 'runs', id);
    const config = path.join(out, 'config', id);
    mkdirSync(config, { recursive: true });
    mkdirSync(path.join(out, 'logs'), { recursive: true });
    const env = { ...process.env, CLAUDE_CONFIG_DIR: config };
    for (const name of STRIP) delete env[name];
    const log = createWriteStream(path.join(out, 'logs', `${id}.jsonl`));
    const started = Date.now();
    const child = spawn(
      'claude',
      ['-p', PROMPTS[entry.task], '--model', MODEL, '--output-format', 'stream-json', '--verbose', '--dangerously-skip-permissions'],
      { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    child.stdout.pipe(log);
    child.stderr.on('data', (d) => log.write(`${JSON.stringify({ type: 'stderr', text: String(d) })}\n`));
    const timer = setTimeout(() => child.kill('SIGTERM'), TIMEOUT_MS);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      log.end();
      const status = { id, code, signal, seconds: Math.round((Date.now() - started) / 1000), timedOut: signal === 'SIGTERM' };
      writeFileSync(path.join(out, 'logs', `${id}.status.json`), `${JSON.stringify(status)}\n`);
      process.stdout.write(`done ${id} code=${code} ${status.seconds}s\n`);
      resolve();
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const map = JSON.parse(readFileSync(path.join(out, 'map.json'), 'utf8'));
  // Interleave tasks and conditions so a slow stretch of the API hits every condition alike.
  const ids = Object.keys(map)
    .filter((id) => !existsSync(path.join(out, 'logs', `${id}.status.json`)))
    .sort((a, b) => map[a].replicate - map[b].replicate || map[a].condition.localeCompare(map[b].condition) || map[a].task.localeCompare(map[b].task));
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < ids.length) {
        const id = ids[next++];
        await runOne(id, map[id]);
      }
    }),
  );
}
