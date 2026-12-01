import { describe, expect, it } from 'vitest';
import type { Invoice } from './billing';
import { previewDataMode, previewFixture } from './worstCase';

describe('previewDataMode', () => {
  it('reads ?data=worst outside production', () => {
    expect(previewDataMode('?data=worst', false)).toBe('worst');
  });

  it('keeps the demo data in production, whatever the URL says', () => {
    expect(previewDataMode('?data=worst', true)).toBe('demo');
    expect(previewDataMode('?data=empty', true)).toBe('demo');
  });

  it('reads ?data=empty, and anything unknown is the demo', () => {
    expect(previewDataMode('?data=empty', false)).toBe('empty');
    expect(previewDataMode('?data=nope', false)).toBe('demo');
    expect(previewDataMode('', false)).toBe('demo');
  });
});

describe('previewFixture', () => {
  const demo = { invoices: [], activity: [] };

  it('starts the empty preview with no invoices and no activity', () => {
    expect(previewFixture('empty', 'USD', { invoices: [invoice('INV-1', 'Hooli', 10)], activity: [] })).toEqual({ invoices: [], activity: [] });
  });

  it('hands the demo data back as it is', () => {
    const data = { invoices: [invoice('INV-1', 'Hooli', 10)], activity: [] };
    expect(previewFixture('demo', 'USD', data)).toBe(data);
  });

  it('spreads the worst cases over the first rows, as real data would', () => {
    const { invoices, activity } = previewFixture('worst', 'USD', demo);
    const [first, second, third] = invoices;
    expect(first?.customer).toBe('Wiśniewska-Kowalczyk Präzisionswerkzeuge GmbH & Co. KG');
    expect(second?.customer).toBe('bartholomew.fitzgerald@northwind-industries-holdings.example.com');
    expect(third?.customer).toBe('Jo');
    expect(invoices.some((it) => it.amount === 12_840_000.99)).toBe(true);
    expect(invoices.some((it) => it.id === 'INV-100000')).toBe(true);
    // Every activity line points at an invoice that is there.
    for (const entry of activity) expect(invoices.map((it) => it.id)).toContain(entry.id);
  });

  it('bills the worst amounts in whole won', () => {
    const { invoices } = previewFixture('worst', 'KRW', demo);
    expect(invoices.every((it) => Number.isInteger(it.amount))).toBe(true);
    expect(invoices.some((it) => it.amount === 17_120_000_000)).toBe(true);
  });
});

function invoice(id: string, customer: string, amount: number): Invoice {
  return { id, customer, amount, due: '2026-10-20', status: 'due', flagged: false, folder: null };
}
