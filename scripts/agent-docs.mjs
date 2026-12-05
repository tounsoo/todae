// The agent-facing docs: the files that tell an agent how to change todae. agent-doc-paths, agent-doc-dupes and the
// eval inventory read this list. Since the strict prune only AGENTS.md, CLAUDE.md, ARCHITECTURE.md, CONTRIBUTING.md,
// apps/docs/TRANSLATING.md and the pull request template exist; the patterns for skills, rules, playbooks, the glossary
// and decisions match nothing, and stay so the checks cover such a file if it comes back and the inventory still
// counts older trees.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const AGENT_DOCS = [
  'AGENTS.md',
  'CLAUDE.md',
  'ARCHITECTURE.md',
  'CONTRIBUTING.md',
  'GLOSSARY.md',
  'apps/docs/TRANSLATING.md',
  '.github/pull_request_template.md',
  '.claude/skills/**/*.md',
  '.agents/playbooks/*.md',
  '.cursor/rules/*.mdc',
  '.cursor/skills/**/*.md',
  'packages/design-system/.cursor/rules/*.mdc',
  'docs/decisions/*.md',
];

function walk(root, dir) {
  const full = path.join(root, dir);
  if (!existsSync(full)) return [];
  const out = [];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(root, rel));
    else out.push(rel);
  }
  return out;
}

function matches(file, pattern) {
  const source = pattern
    .split('**/')
    .map((part) => part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'))
    .join('(?:.*/)?');
  return new RegExp(`^${source}$`).test(file);
}

export function agentDocFiles(root) {
  const files = new Set();
  for (const pattern of AGENT_DOCS) {
    if (!pattern.includes('*')) {
      if (existsSync(path.join(root, pattern))) files.add(pattern);
      continue;
    }
    const base = pattern.slice(0, pattern.indexOf('*')).replace(/\/[^/]*$/, '');
    for (const file of walk(root, base)) if (matches(file, pattern)) files.add(file);
  }
  return [...files].sort();
}
