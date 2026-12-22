import { describe, expect, it } from 'vitest';
import { BUNDLE_BUDGETS, evaluateBundleBudgets, formatBudgetTable } from './budget.ts';
import { metric, type CaseResult } from './record.ts';

function bundleCase(id: string, minBytes: number, gzipBytes: number): CaseResult {
  return {
    id,
    title: id,
    metrics: {
      minBytes: metric('count', 'bytes', [minBytes]),
      gzipBytes: metric('count', 'bytes', [gzipBytes]),
    },
  };
}

describe('bundle budgets', () => {
  it('passes when every budgeted target is at or under its gzip ceiling', () => {
    const cases = [
      bundleCase('bundle/Button', 25_000, 10_000),
      bundleCase('bundle/field-text-input', 14_000, 7_000),
    ];
    const report = evaluateBundleBudgets(cases, {
      'bundle/Button': 12_000,
      'bundle/field-text-input': 7_000,
    });
    expect(report.ok).toBe(true);
    expect(report.failures).toEqual([]);
    expect(report.rows.map((row) => row.status)).toEqual(['pass', 'pass']);
    expect(formatBudgetTable(report)).toContain('All 2 bundle budgets passed.');
  });

  it('fails when a target exceeds its gzip ceiling, is missing, or errored', () => {
    const cases: CaseResult[] = [
      bundleCase('bundle/Button', 32_000, 12_500),
      { id: 'bundle/field-text-input', title: 'field', metrics: {}, error: 'missing export' },
    ];
    const report = evaluateBundleBudgets(cases, {
      'bundle/Button': 12_000,
      'bundle/field-text-input': 7_000,
      'bundle/Dialog': 20_000,
    });
    expect(report.ok).toBe(false);
    expect(report.failures.map((row) => [row.id, row.status])).toEqual([
      ['bundle/Button', 'over'],
      ['bundle/field-text-input', 'error'],
      ['bundle/Dialog', 'missing'],
    ]);
    const table = formatBudgetTable(report);
    expect(table).toContain('FAIL (over)');
    expect(table).toContain('FAIL (error)');
    expect(table).toContain('FAIL (missing)');
    expect(table).toContain('3 of 3 bundle budgets failed.');
  });

  it('covers the full entry, stylesheet, and tree-shakeable field subpath in default budgets', () => {
    expect(BUNDLE_BUDGETS['bundle/everything']).toBeGreaterThan(0);
    expect(BUNDLE_BUDGETS['bundle/todae.css']).toBeGreaterThan(0);
    expect(BUNDLE_BUDGETS['bundle/field-text-input']).toBeLessThan(BUNDLE_BUDGETS['bundle/Field']!);
  });
});
