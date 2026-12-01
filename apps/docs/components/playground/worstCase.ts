import type { ActivityEntry, Invoice } from './billing';

/**
 * Which data the preview starts with. `worst` and `empty` are a dev-only
 * stress test (Emil Kowalski's break-ui): realistic worst-case values enter
 * where the demo data does, so a layout that only fits kind data shows it.
 */
export type PreviewDataMode = 'demo' | 'worst' | 'empty';

export type PreviewData = { invoices: readonly Invoice[]; activity: readonly ActivityEntry[] };

/** `?data=worst` or `?data=empty` outside production; the demo everywhere else. */
export function previewDataMode(search: string, production: boolean): PreviewDataMode {
  if (production) return 'demo';
  const asked = new URLSearchParams(search).get('data');
  return asked === 'worst' || asked === 'empty' ? asked : 'demo';
}

// Each row breaks something different, as real data does: a long legal name, an
// unbreakable email, a two-letter name, CJK and emoji, a six-digit number and an amount in the tens of millions.
const WORST = [
  { id: 'INV-100000', customer: 'Wiśniewska-Kowalczyk Präzisionswerkzeuge GmbH & Co. KG', due: '2026-10-02', status: 'overdue', usd: 12_840_000.99, krw: 17_120_000_000 },
  { id: 'INV-99999', customer: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com', due: '2026-10-28', status: 'draft', usd: 0.01, krw: 10 },
  { id: 'INV-99998', customer: 'Jo', due: '2026-10-20', status: 'due', usd: 999_999.5, krw: 1_333_333_000 },
  { id: 'INV-99997', customer: '株式会社ノースウィンド・インダストリーズ・ホールディングス', due: '2026-09-01', status: 'overdue', usd: 48_210.75, krw: 64_280_000 },
  { id: 'INV-99996', customer: '🚀 Rocket & Sons Interplanetary Logistics', due: '2026-10-01', status: 'paid', usd: 7_400_000, krw: 9_860_000_000 },
] as const;

export function previewFixture(mode: PreviewDataMode, currency: string, demo: PreviewData): PreviewData {
  if (mode === 'demo') return demo;
  if (mode === 'empty') return { invoices: [], activity: [] };
  const invoices: Invoice[] = WORST.map(({ usd, krw, ...invoice }) => ({
    ...invoice,
    amount: currency === 'KRW' ? krw : usd,
    flagged: false,
    folder: null,
  }));
  const [longest, email] = invoices;
  const activity: ActivityEntry[] = [
    { kind: 'paid', id: 'INV-99996', customer: '🚀 Rocket & Sons Interplanetary Logistics' },
    { kind: 'reminded', id: longest!.id, customer: longest!.customer },
    { kind: 'created', id: email!.id, customer: email!.customer },
    { kind: 'moved', id: longest!.id, folder: 'disputed' },
  ];
  return { invoices, activity };
}
