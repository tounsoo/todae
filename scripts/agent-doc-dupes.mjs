// A rule is stated once. When two agent docs carry the same sentence, or a near copy of it, one of them drifts the
// next time the rule changes, and an agent reads both. Decisions are history and may repeat what they decided.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { agentDocFiles } from './agent-docs.mjs';
import { DECISIONS_DIR } from './decision-paths.mjs';

const MIN_WORDS = 12;
const THRESHOLD = 0.5;
const FIX = 'Keep it in one file and link to it from the other.';

function sentences(text) {
  const out = [];
  const lines = text.split(/\r?\n/);
  let fenced = false;
  lines.forEach((line, index) => {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const plain = line.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`[^`]*`/g, ' ');
    for (const sentence of plain.split(/(?<=[.!?:])\s+/)) {
      const words = sentence
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter(Boolean);
      if (words.length < MIN_WORDS) continue;
      const grams = new Set();
      for (let i = 0; i + 3 <= words.length; i += 1) grams.add(words.slice(i, i + 3).join(' '));
      out.push({ line: index + 1, grams });
    }
  });
  return out;
}

function similarity(a, b) {
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;
  return shared / (a.size + b.size - shared);
}

export function checkAgentDocDupes(root) {
  const docs = agentDocFiles(root)
    .filter((file) => !file.startsWith(`${DECISIONS_DIR}/`))
    .map((file) => ({ file, sentences: sentences(readFileSync(path.join(root, file), 'utf8')) }));
  const problems = [];
  for (let i = 0; i < docs.length; i += 1) {
    for (let j = i + 1; j < docs.length; j += 1) {
      for (const a of docs[i].sentences) {
        for (const b of docs[j].sentences) {
          if (similarity(a.grams, b.grams) < THRESHOLD) continue;
          problems.push(`${docs[i].file}:${a.line} and ${docs[j].file}:${b.line} state the same sentence. ${FIX}`);
        }
      }
    }
  }
  return problems;
}
