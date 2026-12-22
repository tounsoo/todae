#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { APPROVAL_HINT, removalFailure, type TokenApiBreak } from './tokens/api.ts';
import { checkTokenApi } from './tokens/api-check.ts';
import { gitRoot } from './tokens/git.ts';
import { fail } from './tokens/shared.ts';

const SNAPSHOT = 'packages/design-system/tokens/api.json';
const APPROVALS = 'packages/design-system/tokens/api-approved-removals.json';

const USAGE = `Usage: check-token-api.ts [--base <sha>] [--head <sha>]

Defaults are --base origin/main --head HEAD. Fails when a public token path
disappeared or its type changed between the base and the head, including a
path that a later commit puts back. A changeset does not waive that. A path
listed in tokens/api-approved-removals.json with a filled approval note is
skipped. Adding a path is allowed.
`;

export function auditRange(base: string, head: string): TokenApiBreak[] {
  const root = gitRoot(process.cwd());
  return checkTokenApi({
    base,
    head,
    snapshot: SNAPSHOT,
    snapshotLabel: 'tokens/api.json',
    approvals: APPROVALS,
    approvalsLabel: 'tokens/api-approved-removals.json',
    cwd: root,
    approvalHint: APPROVAL_HINT,
    snapshotHint: 'Run pnpm tokens and commit tokens/api.json.',
    strictSnapshot: true,
  }).breaks;
}

function run(argv: string[]): void {
  const { values } = parseArgs({
    args: argv,
    options: {
      base: { type: 'string' },
      head: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }
  const base = values.base ?? 'origin/main';
  const head = values.head ?? 'HEAD';
  const removed = auditRange(base, head);
  if (removed.length > 0) fail(removalFailure(removed));
  process.stdout.write('Public token API has no removals or renames.\n');
}

function invokedPath(): string | null {
  try {
    return process.argv[1] ? realpathSync(resolve(process.argv[1])) : null;
  } catch {
    return null;
  }
}

const invoked = invokedPath();
if (invoked && pathToFileURL(invoked).href === import.meta.url) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
