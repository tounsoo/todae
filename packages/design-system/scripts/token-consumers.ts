#!/usr/bin/env node
import { appendFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { reportTokenConsumers } from './tokens/consumers-report.ts';
import { gitRoot } from './tokens/git.ts';

const CATALOG = 'packages/design-system/tokens/tokens.generated.json';

const USAGE = `Usage: token-consumers.ts [--base <sha>] [--head <sha>] [--summary <file>]

Defaults are --base origin/main --head HEAD. Prints the components that read
a token whose value or type changed. Appends the same report to --summary.
Exits 0 even when the report cannot be built.
`;

function summaryArg(argv: string[]): string | undefined {
  const index = argv.indexOf('--summary');
  const value = index >= 0 ? argv[index + 1] : undefined;
  if (!value || value.startsWith('--')) return undefined;
  return value;
}

function emit(text: string, summary: string | undefined): void {
  const body = text.endsWith('\n') ? text : `${text}\n`;
  process.stdout.write(body);
  if (!summary) return;
  try {
    appendFileSync(summary, body);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stdout.write(`Token consumer report unavailable: ${reason}\n`);
  }
}

function isConsumerPath(file: string): boolean {
  if (file.endsWith('.generated.css') || file.endsWith('.test.tsx') || file.endsWith('.test.ts')) return false;
  if (/^packages\/design-system\/src\/components\/[^/]+\.module\.css$/.test(file)) return true;
  if (/^packages\/design-system\/src\/components\/[^/]+\.tsx$/.test(file)) return true;
  return /^packages\/design-system\/src\/.+\.css$/.test(file) && !file.endsWith('.module.css');
}

function reportRange(base: string, head: string): string {
  const root = gitRoot(process.cwd());
  return reportTokenConsumers({
    base,
    head,
    catalog: CATALOG,
    catalogLabel: 'tokens.generated.json',
    catalogHint: 'Run pnpm tokens and commit tokens/tokens.generated.json.',
    cwd: root,
    stripPrefix: 'packages/design-system/',
    filter: isConsumerPath,
  }).markdown;
}

function run(argv: string[]): void {
  const summary = summaryArg(argv);
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        base: { type: 'string' },
        head: { type: 'string' },
        summary: { type: 'string' },
        help: { type: 'boolean', default: false },
      },
    });
    if (values.help) {
      emit(USAGE, summary);
      return;
    }
    emit(reportRange(values.base ?? 'origin/main', values.head ?? 'HEAD'), summary);
  } catch (error) {
    emit(`Token consumer report unavailable: ${error instanceof Error ? error.message : String(error)}`, summary);
  }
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
  run(process.argv.slice(2));
}
