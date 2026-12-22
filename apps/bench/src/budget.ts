import type { CaseResult } from './record.ts';

/** Max gzipped byte budgets enforced in CI for representative package entries. */
export const BUNDLE_BUDGETS: Readonly<Record<string, number>> = {
  'bundle/everything': 165_000,
  'bundle/todae.css': 46_000,
  'bundle/Badge': 1_000,
  'bundle/Button': 12_000,
  'bundle/Dialog': 20_000,
  'bundle/Field': 45_000,
  'bundle/field-text-input': 7_000,
  'bundle/Menu': 28_000,
  'bundle/Popover': 8_500,
  'bundle/Tooltip': 3_500,
};

/** Status of a single bundle budget target. */
export type BundleBudgetStatus = 'pass' | 'over' | 'missing' | 'error';

/** Evaluated row for a single budgeted bundle target. */
export type BundleBudgetRow = {
  id: string;
  title: string;
  minBytes: number | null;
  gzipBytes: number | null;
  budgetBytes: number;
  deltaBytes: number | null;
  status: BundleBudgetStatus;
  error?: string;
};

/** Full evaluation result across all budgeted targets. */
export type BundleBudgetReport = {
  ok: boolean;
  rows: BundleBudgetRow[];
  failures: BundleBudgetRow[];
};

/** Evaluates measured bundle cases against gzipped byte budgets. */
export function evaluateBundleBudgets(
  results: readonly CaseResult[],
  budgets: Readonly<Record<string, number>> = BUNDLE_BUDGETS,
): BundleBudgetReport {
  const byId = new Map(results.map((item) => [item.id, item]));
  const rows: BundleBudgetRow[] = [];

  for (const [id, budgetBytes] of Object.entries(budgets)) {
    const found = byId.get(id);
    if (!found) {
      rows.push({
        id,
        title: id,
        minBytes: null,
        gzipBytes: null,
        budgetBytes,
        deltaBytes: null,
        status: 'missing',
        error: 'bundle case was not measured',
      });
      continue;
    }
    if (found.error) {
      rows.push({
        id,
        title: found.title,
        minBytes: null,
        gzipBytes: null,
        budgetBytes,
        deltaBytes: null,
        status: 'error',
        error: found.error,
      });
      continue;
    }
    const minBytes = found.metrics.minBytes?.median ?? null;
    const gzipBytes = found.metrics.gzipBytes?.median ?? null;
    if (gzipBytes === null) {
      rows.push({
        id,
        title: found.title,
        minBytes,
        gzipBytes: null,
        budgetBytes,
        deltaBytes: null,
        status: 'missing',
        error: 'gzipBytes metric is missing',
      });
      continue;
    }
    const deltaBytes = gzipBytes - budgetBytes;
    rows.push({
      id,
      title: found.title,
      minBytes,
      gzipBytes,
      budgetBytes,
      deltaBytes,
      status: gzipBytes <= budgetBytes ? 'pass' : 'over',
    });
  }

  const failures = rows.filter((row) => row.status !== 'pass');
  return { ok: failures.length === 0, rows, failures };
}

function formatKiB(bytes: number | null): string {
  if (bytes === null) return '-';
  return `${(bytes / 1024).toFixed(2)} KiB`;
}

function formatHeadroom(row: BundleBudgetRow): string {
  if (row.deltaBytes === null) return row.error ?? row.status;
  const pct = ((row.deltaBytes / row.budgetBytes) * 100).toFixed(1);
  if (row.deltaBytes <= 0) return `${formatKiB(Math.abs(row.deltaBytes))} left (${pct}%)`;
  return `+${formatKiB(row.deltaBytes)} over (+${pct}%)`;
}

/** Formats a bundle budget evaluation as a Markdown table suitable for terminal logs and GitHub step summaries. */
export function formatBudgetTable(report: BundleBudgetReport): string {
  const lines = [
    '## Bundle budgets',
    '',
    '| Target | Minified | Gzip | Budget (gzip) | Margin | Status |',
    '| --- | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const row of report.rows) {
    const statusLabel = row.status === 'pass' ? 'pass' : `FAIL (${row.status})`;
    lines.push(
      `| \`${row.id}\` | ${formatKiB(row.minBytes)} | ${formatKiB(row.gzipBytes)} | ${formatKiB(row.budgetBytes)} | ${formatHeadroom(row)} | ${statusLabel} |`,
    );
  }
  lines.push('');
  lines.push(
    report.ok
      ? `All ${report.rows.length} bundle budgets passed.`
      : `${report.failures.length} of ${report.rows.length} bundle budgets failed.`,
  );
  return `${lines.join('\n')}\n`;
}
