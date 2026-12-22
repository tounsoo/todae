import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureBundles } from './bundle.ts';
import { evaluateBundleBudgets, formatBudgetTable } from './budget.ts';
import { PACKAGE_DIR } from './git.ts';

export function parseBudgetArgs(
  argv: readonly string[],
  cwd: string = process.env.INIT_CWD ?? process.cwd(),
): { dir: string; summary?: string } {
  let dir = PACKAGE_DIR;
  let summary: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--dir') {
      const value = argv[++i];
      if (!value) throw new Error('Missing value for --dir');
      dir = resolve(cwd, value);
    } else if (arg?.startsWith('--dir=')) {
      const value = arg.slice('--dir='.length);
      if (!value) throw new Error('Missing value for --dir');
      dir = resolve(cwd, value);
    } else if (arg === '--summary') {
      const value = argv[++i];
      if (value === undefined) throw new Error('Missing value for --summary');
      if (value.length > 0) summary = resolve(cwd, value);
    } else if (arg?.startsWith('--summary=')) {
      const value = arg.slice('--summary='.length);
      if (value.length > 0) summary = resolve(cwd, value);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { dir, summary };
}

async function main(): Promise<void> {
  const { dir, summary } = parseBudgetArgs(process.argv.slice(2));
  const results = await measureBundles(dir);
  const report = evaluateBundleBudgets(results);
  const markdown = formatBudgetTable(report);

  process.stdout.write(markdown);
  if (summary) {
    await appendFile(summary, `\n${markdown}`, 'utf8');
  }

  if (!report.ok) {
    for (const failure of report.failures) {
      const detail =
        failure.status === 'over' && failure.gzipBytes !== null
          ? `${failure.gzipBytes} B > ${failure.budgetBytes} B`
          : (failure.error ?? failure.status);
      process.stderr.write(`Bundle budget failed for ${failure.id}: ${detail}\n`);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
