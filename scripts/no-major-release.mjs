// Todae stays on 0.x until Ben says otherwise: a breaking change is a minor bump, and no changeset is major.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const PACKAGE = '@tounsoo/todae';
const MANIFEST = 'packages/design-system/package.json';

export function checkNoMajorRelease(root) {
  const problems = [];
  const manifest = path.join(root, MANIFEST);
  if (existsSync(manifest)) {
    const { version = '0.0.0' } = JSON.parse(readFileSync(manifest, 'utf8'));
    if (Number(version.split('.')[0]) >= 1) {
      problems.push(`${MANIFEST} is at ${version}. Todae does not release 1.0.0 until Ben says so; put the version back on 0.x.`);
    }
  }
  const dir = path.join(root, '.changeset');
  if (!existsSync(dir)) return problems;
  for (const name of readdirSync(dir).filter((entry) => entry.endsWith('.md') && entry !== 'README.md').sort()) {
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(path.join(dir, name), 'utf8'))?.[1] ?? '';
    for (const line of front.split(/\r?\n/)) {
      const match = /^\s*["']?([^"':]+)["']?\s*:\s*["']?(\w+)["']?\s*$/.exec(line);
      if (match?.[1] === PACKAGE && match[2] === 'major') {
        problems.push(`.changeset/${name} bumps ${PACKAGE} major, which would release 1.0.0. Use minor for a breaking change.`);
      }
    }
  }
  return problems;
}
