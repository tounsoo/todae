// Every repo path an agent doc names must exist, so an agent never follows a doc to a file that is gone.
// decision-paths covers docs/decisions; this covers the rest of scripts/agent-docs.mjs. A path may be written from
// the repo root, from packages/design-system or from apps/docs, as CONTRIBUTING.md and ARCHITECTURE.md do.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { agentDocFiles } from './agent-docs.mjs';
import { DECISIONS_DIR, REMOVAL, clauses, namedPaths, rootEntries } from './decision-paths.mjs';

const PACKAGE_BASES = ['', 'packages/design-system', 'packages/design-system/src', 'apps/docs'];
// Where a doc says its paths are relative to the package or the docs app. Everywhere else a path is from the root.
const SCOPED = [
  { file: 'ARCHITECTURE.md', section: () => true, bases: PACKAGE_BASES },
  {
    file: 'CONTRIBUTING.md',
    section: (heading) => ['Where a change goes', 'Files to copy'].includes(heading),
    bases: PACKAGE_BASES,
  },
  { file: 'apps/docs/TRANSLATING.md', section: () => true, bases: ['', 'apps/docs'] },
];
const FIX = 'Fix the path or drop the sentence; a doc that points at a missing file sends agents looking for it.';
// A code span that is a pattern, not a path: an ellipsis or a run of N standing for a number.
const PLACEHOLDER = /`[^`]*(?:…|\bN{3,}\b)[^`]*`/g;
// "not `docs/adr/`" and "_Avoid_: `docs/adr/`" name a path to say it is not used.
const NEGATED = /(?:\bnot\s+|_Avoid_:\s*)`[^`]*`/g;
// "a test fails while `.changeset/pre.json` exists" names a path that must stay absent.
const ABSENT = /\b(?:while|if|when|once)\s+`[^`]*`\s+exists\b/g;

export function checkAgentDocPaths(root) {
  const rootOnly = rootEntries(root);
  const withBases = new Map();
  const rootsFor = (bases) => {
    const key = bases.join('|');
    if (!withBases.has(key)) {
      const entries = new Set(rootOnly.entries);
      for (const base of bases.filter(Boolean)) {
        const dir = path.join(root, base);
        if (existsSync(dir)) for (const name of readdirSync(dir)) if (!rootOnly.ignored.has(name)) entries.add(name);
      }
      withBases.set(key, { entries, ignored: rootOnly.ignored });
    }
    return withBases.get(key);
  };
  const problems = [];
  for (const file of agentDocFiles(root)) {
    if (file.startsWith(`${DECISIONS_DIR}/`)) continue;
    const lines = readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
    const scoped = SCOPED.find((entry) => entry.file === file);
    let heading = '';
    lines.forEach((line, index) => {
      const title = /^#{2,3} (.*)$/.exec(line);
      if (title) heading = title[1].trim();
      const bases = scoped?.section(heading) ? scoped.bases : [''];
      const roots = bases.length > 1 ? rootsFor(bases) : rootOnly;
      for (const clause of clauses(line.replace(PLACEHOLDER, '').replace(NEGATED, '').replace(ABSENT, ''))) {
        if (REMOVAL.test(clause.replace(/`[^`]*`/g, ''))) continue;
        for (const ref of namedPaths(clause, roots)) {
          if (ref.problem) {
            problems.push(`${file}:${index + 1}: ${ref.problem}`);
            continue;
          }
          if (resolves(root, file, ref, bases)) continue;
          problems.push(`${file}:${index + 1}: names \`${ref.shown}\`, which does not exist. ${FIX}`);
        }
      }
    });
  }
  return [...new Set(problems)];
}

function resolves(root, file, ref, bases) {
  const candidates = ref.link
    ? [path.resolve(root, path.dirname(file), ref.path), path.resolve(root, ref.path)]
    : bases.map((base) => path.resolve(root, base, ref.path));
  if (candidates.some((candidate) => existsSync(candidate))) return true;
  return candidates.some((candidate) => ignored(root, candidate));
}

// Build output and local folders (dist, .verify, .cloudflare) are named on purpose and exist only on a machine
// that made them. Outside a git checkout nothing counts as ignored.
function ignored(root, target) {
  try {
    execFileSync('git', ['check-ignore', '-q', '--no-index', path.relative(root, target)], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
