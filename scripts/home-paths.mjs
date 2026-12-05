// Every tounsoo/home path an agent doc names must exist on home's main, so a doc never sends an agent to a home
// file that home deleted. A home path is a code span under `standards/` or `playbooks/` (this repo has neither
// directory) or a link into github.com/tounsoo/home. Home is private, so CI has no copy: the check runs where a
// home checkout exists (TODAE_HOME, ~/repos/home, /agent/repos/home or a sibling `home`) and says when it skipped.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { agentDocFiles } from './agent-docs.mjs';

const SPAN = /`((?:standards|playbooks)\/[\w./-]+)`/g;
const LINK = /https:\/\/github\.com\/tounsoo\/home\/(?:blob|tree)\/[^/\s)]+\/([^\s)#]+)/g;
const STRUCK = /~~.*?~~/g;
const FIX = 'Point at the file that replaced it or drop the sentence.';

export function homeCandidates(root, env = process.env) {
  return [env.TODAE_HOME, path.join(env.HOME ?? os.homedir(), 'repos/home'), '/agent/repos/home', path.resolve(root, '../home')].filter(Boolean);
}

const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

// The files on home's main: origin/main when the checkout has it, else its HEAD. null when there is no checkout.
export function homeFiles(root, env = process.env, candidates = homeCandidates(root, env)) {
  for (const dir of candidates) {
    if (!existsSync(path.join(dir, '.git'))) continue;
    let ref = 'origin/main';
    try {
      git(dir, 'rev-parse', '--verify', '-q', ref);
    } catch {
      ref = 'HEAD';
    }
    try {
      const files = git(dir, 'ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean);
      return { dir, ref, files: new Set(files) };
    } catch {
      continue;
    }
  }
  return null;
}

export function checkHomePaths(root, files) {
  const dirs = new Set();
  for (const file of files) for (let at = file.indexOf('/'); at > 0; at = file.indexOf('/', at + 1)) dirs.add(file.slice(0, at));
  const exists = (name) => files.has(name.replace(/\/$/, '')) || dirs.has(name.replace(/\/$/, ''));
  const problems = [];
  for (const doc of agentDocFiles(root)) {
    const lines = readFileSync(path.join(root, doc), 'utf8').split('\n');
    lines.forEach((line, index) => {
      const text = line.replace(STRUCK, '');
      const named = [...text.matchAll(SPAN), ...text.matchAll(LINK)].sort((a, b) => a.index - b.index).map((m) => m[1]);
      for (const name of named) {
        if (!exists(name)) problems.push(`${doc}:${index + 1}: names home's \`${name}\`, which home's main does not have. ${FIX}`);
      }
    });
  }
  return problems;
}
