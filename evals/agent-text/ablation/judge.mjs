// Blinded judge: a different model (Sonnet) scores each bundle in its own fresh process, in a shuffled order,
// seeing only the task, a reference and the bundle under a new random label. Labels map back after scoring.
// Usage: node evals/agent-text/ablation/judge.mjs --out <dir> [--concurrency 4]
import { spawn } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[args.indexOf('--out') + 1]);
const concurrency = Number(args.includes('--concurrency') ? args[args.indexOf('--concurrency') + 1] : 4);
export const JUDGE_MODEL = 'claude-sonnet-5-5';
const TEMPLATE = readFileSync(path.join(HERE, 'judge-prompt.md'), 'utf8');
const TASKS = {
  t1: { prompt: 'tasks/t1-mark.prompt.md', reference: 'tasks/t1-reference.md' },
  t2: { prompt: 'tasks/t2-skipdelay.prompt.md', reference: 'tasks/t2-reference.patch' },
};
const read = (rel) => readFileSync(path.join(HERE, rel), 'utf8');

function judgeOne(label, task, bundle) {
  const artifact = existsSync(path.join(bundle, 'built-css.txt'))
    ? `\n## Attempt: built CSS rules that mention mark\n\n\`\`\`css\n${readFileSync(path.join(bundle, 'built-css.txt'), 'utf8')}\n\`\`\`\n`
    : '';
  const reference = TASKS[task].reference.endsWith('.patch') ? `\`\`\`diff\n${read(TASKS[task].reference)}\n\`\`\`` : read(TASKS[task].reference);
  // Replacer functions, not strings: a replacement string reads `$&` and `$'` in a diff as patterns (DEVIATIONS.md).
  const prompt = TEMPLATE.replace('{{TASK}}', () => read(TASKS[task].prompt).split('\n\nWork only in this checkout.')[0])
    .replace('{{REFERENCE}}', () => reference)
    .replace('{{DIFF}}', () => readFileSync(path.join(bundle, 'diff.patch'), 'utf8'))
    .replace('{{ARTIFACT}}', () => artifact);
  const cwd = path.join(out, 'judge-cwd', label);
  mkdirSync(cwd, { recursive: true });
  return new Promise((resolve) => {
    const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(out, 'judge-config', label) };
    for (const name of ['CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD', 'CLAUDE_ADDITIONAL_DIRECTORIES', 'GH_TOKEN', 'GITHUB_TOKEN']) delete env[name];
    const child = spawn('claude', ['-p', '--model', JUDGE_MODEL, '--output-format', 'json', '--tools', ''], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (d) => (text += d));
    child.stdin.end(prompt);
    child.on('close', () => {
      let score;
      try {
        const result = JSON.parse(text).result ?? '';
        score = JSON.parse(result.slice(result.indexOf('{'), result.lastIndexOf('}') + 1));
      } catch (error) {
        score = { error: String(error), raw: text.slice(0, 500) };
      }
      resolve(score);
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const map = JSON.parse(readFileSync(path.join(out, 'map.json'), 'utf8'));
  mkdirSync(path.join(out, 'judge'), { recursive: true });
  const queue = Object.keys(map)
    .filter((id) => existsSync(path.join(out, 'bundles', id, 'diff.patch')) && !existsSync(path.join(out, 'judge', `${id}.json`)))
    .map((id) => ({ id, label: randomBytes(3).toString('hex'), key: randomInt(1 << 30) }))
    .sort((a, b) => a.key - b.key);
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < queue.length) {
        const { id, label } = queue[next++];
        const score = await judgeOne(label, map[id].task, path.join(out, 'bundles', id));
        writeFileSync(path.join(out, 'judge', `${id}.json`), `${JSON.stringify({ label, model: JUDGE_MODEL, ...score }, null, 2)}\n`);
        process.stdout.write(`judged ${label}\n`);
      }
    }),
  );
}
