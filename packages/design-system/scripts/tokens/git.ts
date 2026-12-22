import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fail } from './shared.ts';

export function git(args: string[], cwd?: string): string {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const stderr = typeof error === 'object' && error !== null && 'stderr' in error && typeof error.stderr === 'string' ? error.stderr.trim() : '';
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(stderr || message, { cause: error });
  }
}

export function gitRoot(cwd: string): string {
  try {
    return realpathSync(git(['rev-parse', '--show-toplevel'], cwd).trim());
  } catch {
    fail(`Not inside a git repository: ${cwd}`);
  }
}

/** Resolves symlinks on the deepest existing ancestor of `abs`, preserving any trailing non-existent segments. */
function canonicalPath(abs: string): string {
  const tail: string[] = [];
  let cursor = abs;
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) return abs;
    tail.push(basename(cursor));
    cursor = parent;
  }
  const base = realpathSync(cursor);
  return tail.length > 0 ? join(base, ...tail.reverse()) : base;
}

/** Converts `file` (relative to `cwd`) into a forward-slash path relative to the git repository root. */
export function repoPath(file: string, cwd: string, root = gitRoot(cwd)): string {
  const realCwd = realpathSync(cwd);
  const abs = canonicalPath(resolve(realCwd, file));
  const rel = relative(root, abs);
  if (rel === '..' || rel.startsWith(`..${sep}`)) {
    fail(`Path "${file}" is outside the git repository (${root}).`);
  }
  return rel.split(sep).join('/');
}

export function resolveCommit(rev: string, cwd?: string): string {
  return git(['rev-parse', '--verify', `${rev}^{commit}`], cwd).trim();
}

export function gitFileAt(sha: string, path: string, cwd?: string): string | null {
  try {
    git(['cat-file', '-e', `${sha}:${path}`], cwd);
  } catch {
    return null;
  }
  return git(['show', `${sha}:${path}`], cwd);
}

export function gitFilesAt(sha: string, cwd?: string): string[] {
  return git(['ls-tree', '-r', '--full-tree', '--name-only', sha], cwd)
    .split('\n')
    .filter((line) => line.length > 0);
}

export function gitContains(sha: string, ancestor: string, cwd?: string): boolean {
  try {
    git(['merge-base', '--is-ancestor', ancestor, sha], cwd);
    return true;
  } catch {
    return false;
  }
}
