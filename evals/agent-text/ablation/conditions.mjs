// The three text conditions. Each is a set of edits to a clean export of the eval base; nothing else differs.
// A: every agent-facing doc as committed.  B: A minus the process text (skills, briefs, Cursor docs, the
// process sections of AGENTS.md and CLAUDE.md).  C: B minus the domain docs, leaving the root lines and the
// rule table (data that `pnpm check:self` reads).
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const PROCESS_SECTIONS = ['## Shared rules', '## Approvals', '## Repo lines'];
export const DOMAIN_SECTIONS = ['## Design system docs'];

export const PROCESS_FILES = ['.claude/skills/verify/SKILL.md', '.claude/task-prompt.md', '.cursor/rules/*.mdc', '.cursor/skills/**/*.md'];
export const DOMAIN_FILES = [
  'ARCHITECTURE.md',
  'CONTRIBUTING.md',
  'GLOSSARY.md',
  'apps/docs/TRANSLATING.md',
  '.agents/playbooks/*.md',
  'docs/decisions/*.md',
];

function dropSections(text, headings) {
  const lines = text.split('\n');
  const out = [];
  let skipping = false;
  for (const line of lines) {
    if (/^## /.test(line)) skipping = headings.includes(line.trim());
    if (!skipping) out.push(line);
  }
  return out.join('\n');
}

function expand(tree, pattern) {
  if (!pattern.includes('*')) return existsSync(path.join(tree, pattern)) ? [pattern] : [];
  const base = pattern.slice(0, pattern.indexOf('*')).replace(/\/[^/]*$/, '');
  const regex = new RegExp(
    `^${pattern
      .split('**/')
      .map((part) => part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'))
      .join('(?:.*/)?')}$`,
  );
  const out = [];
  const walk = (dir) => {
    const full = path.join(tree, dir);
    if (!existsSync(full)) return;
    for (const entry of readdirSync(full, { withFileTypes: true })) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(rel);
      else if (regex.test(rel)) out.push(rel);
    }
  };
  walk(base);
  return out;
}

export function removedFiles(tree, condition) {
  const patterns = condition === 'A' ? [] : condition === 'B' ? PROCESS_FILES : [...PROCESS_FILES, ...DOMAIN_FILES];
  return patterns.flatMap((pattern) => expand(tree, pattern));
}

export function applyCondition(tree, condition) {
  if (condition === 'A') return { removed: [] };
  const headings = condition === 'B' ? PROCESS_SECTIONS : [...PROCESS_SECTIONS, ...DOMAIN_SECTIONS];
  const agents = path.join(tree, 'AGENTS.md');
  writeFileSync(agents, dropSections(readFileSync(agents, 'utf8'), headings));
  writeFileSync(path.join(tree, 'CLAUDE.md'), '@AGENTS.md\n');
  const removed = removedFiles(tree, condition);
  for (const file of removed) rmSync(path.join(tree, file));
  // A doc that stays may name a file that went. Strike the name (~~`path`~~), as a real deletion would edit the
  // doc, so the path checks pass in every condition and no replicate starts on a red check:self.
  const struck = [];
  for (const doc of [...expand(tree, '**/*.md'), ...expand(tree, '.cursor/**/*.mdc')]) {
    if (doc.includes('node_modules/')) continue;
    const full = path.join(tree, doc);
    let text = readFileSync(full, 'utf8');
    const before = text;
    for (const file of removed) {
      text = text.split(`\`${file}\``).join(`~~\`${file}\`~~`).split(`~~~~`).join('~~');
      text = text.replace(new RegExp(`\\[([^\\]]*)\\]\\(((?:\\.\\./)*)${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`, 'g'), '~~$1~~');
    }
    if (text !== before) {
      writeFileSync(full, text);
      struck.push(doc);
    }
  }
  if (condition === 'C') {
    // The one test that reads a domain doc: it checks a token's description against ARCHITECTURE.md's Motion
    // entry. With ARCHITECTURE.md gone it would fail on every replicate, so C skips that comparison.
    const test = path.join(tree, 'packages/design-system/src/styles/tokenConsistency.test.ts');
    const text = readFileSync(test, 'utf8');
    const from = "      expect({ name, inArchitecture: motion.includes(name) }).toEqual({ name, inArchitecture: true });\n";
    const before = "    expect(start).toBeGreaterThan(-1);\n";
    if (!text.includes(from) || !text.includes(before)) throw new Error('tokenConsistency.test.ts changed; update the C patch');
    writeFileSync(
      test,
      text
        .replace(
          "    const architecture = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'ARCHITECTURE.md'), 'utf8');\n",
          '',
        )
        .replace(/ {4}\/\/ The sentence in the Motion entry[^\n]*\n {4}const start = [^\n]*\n {4}const motion = [^\n]*\n/, '')
        .replace(before, '')
        .replace(from, ''),
    );
  }
  return { removed, struck };
}
