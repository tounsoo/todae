import {
  auditTokenApiHistory,
  emptyTokenApiApprovals,
  emptyTokenApiSnapshot,
  parseTokenApiApprovals,
  parseTokenApiInput,
  parseTokenApiSnapshot,
  withoutApprovals,
  type TokenApiApprovals,
  type TokenApiBreak,
  type TokenApiSnapshot,
} from './api.ts';
import { git, gitContains, gitFileAt, gitRoot, repoPath } from './git.ts';
import { fail } from './shared.ts';

export type CheckTokenApiOptions = {
  /** Git ref for the base commit (default: `origin/main`). */
  base?: string;
  /** Git ref for the head commit (default: `HEAD`). */
  head?: string;
  /** Path to the committed `api.json` or `tokens.catalog.json` snapshot (default: `tokens.catalog.json`). */
  snapshot?: string;
  /** Optional path to a committed approved-removals JSON file. */
  approvals?: string;
  /** Working directory inside the git repository (default: `process.cwd()`). */
  cwd?: string;
  /** Optional display label used in snapshot error messages (default: `snapshot`). */
  snapshotLabel?: string;
  /** Optional display label used in approvals error messages (default: `approvals`). */
  approvalsLabel?: string;
  /** Optional hint appended to failure messages. */
  approvalHint?: string;
  /** Optional hint appended when a snapshot file is invalid. */
  snapshotHint?: string;
  /** Require strict `api.json` snapshot format (rejecting catalog rows and repeated paths). */
  strictSnapshot?: boolean;
};

export type CheckTokenApiResult = {
  base: string;
  head: string;
  snapshot: string;
  breaks: TokenApiBreak[];
};

export function defaultApprovalHint(approvals?: string): string {
  if (approvals) return `If approved, add the path to ${approvals} with an approval note. Otherwise restore the path.`;
  return 'Restore the path, or pass --approvals <file> with an approval note.';
}

function commitsBetween(base: string, head: string, cwd: string): string[] {
  let text: string;
  try {
    // --first-parent skips commits merged in from main. Those snapshots can
    // lack a path this branch added, which is not a removal on this branch.
    text = git(['rev-list', '--reverse', '--first-parent', `${base}..${head}`], cwd);
  } catch {
    fail(`Could not read commits from ${base} to ${head}.`);
  }
  return text.split('\n').filter((line) => line.length > 0);
}

/**
 * Checks every first-parent commit from `base` to `head` for removed or retyped
 * public tokens in `snapshot` (either an `api.json` or a `tokens.catalog.json`).
 * Putting a path or its old type back in a later commit does not clear the break.
 */
export function checkTokenApi(options: CheckTokenApiOptions = {}): CheckTokenApiResult {
  const cwd = options.cwd ?? process.cwd();
  const root = gitRoot(cwd);
  const base = options.base ?? 'origin/main';
  const head = options.head ?? 'HEAD';
  const snapshotArg = options.snapshot ?? 'tokens.catalog.json';
  const snapshotLabel = options.snapshotLabel ?? snapshotArg;
  const snapshotPath = repoPath(snapshotArg, cwd, root);
  const approvalsArg = options.approvals;
  const approvalsLabel = options.approvalsLabel ?? approvalsArg;
  const approvalsPath = approvalsArg ? repoPath(approvalsArg, cwd, root) : undefined;
  const approvalHint = options.approvalHint ?? defaultApprovalHint(approvalsLabel);
  const snapshotHint = options.snapshotHint ?? `Rebuild and commit ${snapshotLabel}.`;
  const parseSnapshot = options.strictSnapshot ? parseTokenApiSnapshot : parseTokenApiInput;
  let anySeen = false;

  const snapshotAt = (sha: string, seen: { value: boolean }): TokenApiSnapshot => {
    const text = gitFileAt(sha, snapshotPath, root);
    if (text === null) {
      if (seen.value) {
        fail(`${snapshotLabel} is missing from a commit after it was added. ${approvalHint}`);
      }
      // No snapshot at the base means an empty snapshot. The first pull request,
      // which only adds the file, always passes. A later commit on that pull
      // request can still remove or retype a path.
      return emptyTokenApiSnapshot();
    }
    seen.value = true;
    anySeen = true;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      fail(`${snapshotLabel} at ${sha} is not valid JSON. ${snapshotHint}`);
    }
    return parseSnapshot(parsed, { label: snapshotLabel, hint: snapshotHint });
  };

  const approvalsAt = (sha: string): TokenApiApprovals => {
    if (!approvalsPath || !approvalsLabel) return emptyTokenApiApprovals();
    const text = gitFileAt(sha, approvalsPath, root);
    if (text === null) return emptyTokenApiApprovals();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      fail(`${approvalsLabel} is not valid JSON.`);
    }
    return parseTokenApiApprovals(parsed, { label: approvalsLabel, hint: approvalHint });
  };

  const auditHistory = (from: string, commits: string[]): TokenApiBreak[] => {
    const seen = { value: false };
    return auditTokenApiHistory([snapshotAt(from, seen), ...commits.map((sha) => snapshotAt(sha, seen))]);
  };

  const commits = commitsBetween(base, head, root);
  // Branch commits made before main was merged in hold an older main's files,
  // so they are checked against the commit they forked from, not the base.
  const forked = commits.findIndex((sha) => gitContains(sha, base, root));
  const before = forked === -1 ? commits : commits.slice(0, forked);
  const after = forked === -1 ? [] : commits.slice(forked);
  const removed = [...(before.length > 0 ? auditHistory(`${before[0]}^`, before) : []), ...auditHistory(base, after)];
  if (!anySeen) {
    const missingHint = options.snapshotHint ?? 'Check --snapshot or commit the generated file.';
    fail(`${snapshotLabel} not found in ${base}..${head}. ${missingHint}`);
  }
  const breaks = withoutApprovals(removed, approvalsAt(head));
  return { base, head, snapshot: snapshotPath, breaks };
}
