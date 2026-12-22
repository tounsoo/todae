import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { measureBundles } from './bundle.ts';
import { evaluateBundleBudgets, formatBudgetTable } from './budget.ts';

function parseArgs(argv: readonly string[]): { dir: string; summary?: string } {
  let dir = resolve(import.meta.dirname, '../../../packages/design-system');
  let summary: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--dir') {
      const value = argv[++i];
      if (!value) throw new Error('Missing value for --dir');
      dir = resolve(value);
    } else if (arg?.startsWith('--dir=')) {
      const value = arg.slice('--dir='.length);
      if (!value) throw new Error('Missing value for --dir');
      dir = resolve(value);
    } else if (arg === '--summary') {
      const value = argv[++i];
      if (value === undefined) throw new Error('Missing value for --summary');
      if (value.length > 0) summary = value;
    } else if (arg?.startsWith('--summary=')) {
      const value = arg.slice('--summary='.length);
      if (value.length > 0) summary = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { dir, summary };
}

async function main(): Promise<void> {
  const { dir, summary } = parseArgs(process.argv.slice(2));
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

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
