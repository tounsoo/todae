// Splits every agent-facing file into chunks and asks a separate model (Sonnet, read-only tools) to list each
// claim with its class. Writes evals/agent-text/inventory/claims/<chunk>.json and a summary.
// Usage: node evals/agent-text/classify.mjs [--concurrency 6] [--only <file>]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { agentDocFiles } from '../../scripts/agent-docs.mjs';
import { read } from './scope.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'evals/agent-text/inventory/claims');
const MODEL = 'claude-sonnet-5-5';
const MAX_CHUNK = 20000;
const args = process.argv.slice(2);
const concurrency = Number(args[args.indexOf('--concurrency') + 1] || 6) || 6;
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

export function chunk(file, text) {
  const sections = [];
  let current = { heading: '(top)', lines: [] };
  for (const line of text.split('\n')) {
    if (/^## /.test(line)) {
      sections.push(current);
      current = { heading: line.slice(3).trim(), lines: [] };
    }
    current.lines.push(line);
  }
  sections.push(current);
  const chunks = [];
  let packed = null;
  const flush = () => {
    if (packed) chunks.push(packed);
    packed = null;
  };
  for (const section of sections) {
    const body = section.lines.join('\n');
    if (body.trim() === '') continue;
    if (body.length <= MAX_CHUNK) {
      if (packed && packed.text.length + body.length + 1 > MAX_CHUNK) flush();
      if (packed) {
        packed.heading += ` + ${section.heading}`;
        packed.text += `\n${body}`;
      } else packed = { file, heading: section.heading, text: body };
      continue;
    }
    flush();
    let part = [];
    let size = 0;
    let index = 1;
    for (const line of section.lines) {
      if (size + line.length > MAX_CHUNK && /^- /.test(line) && part.length > 0) {
        chunks.push({ file, heading: `${section.heading} (part ${index++})`, text: part.join('\n') });
        part = [];
        size = 0;
      }
      part.push(line);
      size += line.length + 1;
    }
    if (part.length > 0) chunks.push({ file, heading: `${section.heading} (part ${index})`, text: part.join('\n') });
  }
  flush();
  return chunks;
}

const PROMPT = (c) => `You are auditing agent-facing documentation in the todae repository (your working directory).
Do not edit files. Use Read, Grep and Glob to check claims against the code when needed.

File: ${c.file}
Section: ${c.heading}

Split the text below into its separate claims (one bullet, rule, instruction or fact is one claim; a long bullet
with several independent rules may be several claims). For each claim, classify it as exactly one of:
- "restates": it restates what code, types, config, a CI workflow, a script, a test or another doc already says
  (deleting it loses nothing an agent can't get from that source). Name the source in "source".
- "enforceable": it is a rule a linter, compiler check, typed API or test could enforce mechanically. If a check
  already enforces it, set "enforced_by" to that check's path; otherwise propose one in "proposed_enforcer".
- "judgment": an irreducible judgment call or rationale (a "why", a product decision, an approval rule, a
  preference) that no check can catch.
Also say whether the claim is about process/workflow (PR flow, review, deploy, tools, skills) or the domain
(the design system's code, CSS, tokens, docs content) in "kind".

Reply with ONLY a JSON array, no prose, each item:
{"claim": "<=20 word paraphrase", "start": "<first 8 words verbatim>", "bytes": <approx bytes of the claim>,
 "class": "restates"|"enforceable"|"judgment", "kind": "process"|"domain",
 "source": "<path or null>", "enforced_by": "<path or null>", "proposed_enforcer": "<short or null>"}

TEXT:
<<<
${c.text}
>>>`;

function run(c, outFile) {
  return new Promise((resolve) => {
    const child = spawn(
      'claude',
      ['-p', '--model', MODEL, '--output-format', 'json', '--allowedTools', 'Read,Grep,Glob', '--disallowedTools', 'Bash,Edit,Write,NotebookEdit'],
      { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stdin.end(PROMPT(c));
    child.on('close', () => {
      let claims = null;
      let error = null;
      try {
        const result = JSON.parse(out).result ?? '';
        const json = result.slice(result.indexOf('['), result.lastIndexOf(']') + 1);
        claims = JSON.parse(json);
      } catch (e) {
        error = String(e);
      }
      writeFileSync(outFile, `${JSON.stringify({ file: c.file, heading: c.heading, bytes: Buffer.byteLength(c.text), model: MODEL, claims, error }, null, 2)}\n`);
      resolve();
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  const chunks = [];
  for (const file of agentDocFiles(ROOT)) {
    if (only && file !== only) continue;
    chunks.push(...chunk(file, read(ROOT, file)));
  }
  const queue = chunks.map((c, i) => ({ c, outFile: path.join(OUT, `${String(i).padStart(3, '0')}-${c.file.replace(/[^\w.-]+/g, '_')}.json`) }));
  const todo = queue.filter(({ outFile }) => {
    if (!existsSync(outFile)) return true;
    return JSON.parse(readFileSync(outFile, 'utf8')).claims === null;
  });
  process.stdout.write(`${chunks.length} chunks, ${todo.length} to classify\n`);
  let next = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < todo.length) {
        const item = todo[next++];
        await run(item.c, item.outFile);
        process.stdout.write(`done ${path.basename(item.outFile)}\n`);
      }
    }),
  );
}
