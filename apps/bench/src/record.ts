export type MetricKind = 'count' | 'engine' | 'time';

export type Stats = {
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
  n: number;
};

export type Metric = Stats & { kind: MetricKind; unit: string };

export type CaseResult = {
  id: string;
  title: string;
  metrics: Record<string, Metric>;
  error?: string;
};

export type Machine = {
  type: string;
  os: string;
  arch: string;
  cpu: string;
  cpus: number;
  memoryGB: number;
  ci: boolean;
};

export type BenchRecord = {
  schema: 1;
  name: string;
  date: string;
  todae: { version: string; sha: string; ref: string; dirty: boolean };
  bench: { sha: string };
  machine: Machine;
  browser: { name: string; version: string };
  node: string;
  settings: { runs: number; warmups: number; sizes: number[] };
  cases: CaseResult[];
};

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  const low = sorted[lo] as number;
  const high = sorted[hi] as number;
  return low + (high - low) * (at - lo);
}

const round = (value: number) => Math.round(value * 1000) / 1000;

export function stats(samples: readonly number[]): Stats {
  const sorted = samples.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) throw new Error('stats() needs at least one finite sample');
  return {
    median: round(quantile(sorted, 0.5)),
    p25: round(quantile(sorted, 0.25)),
    p75: round(quantile(sorted, 0.75)),
    min: round(sorted[0] as number),
    max: round(sorted[sorted.length - 1] as number),
    n: sorted.length,
  };
}

export function metric(kind: MetricKind, unit: string, samples: readonly number[]): Metric {
  return { kind, unit, ...stats(samples) };
}

export function slug(text: string): string {
  let name = text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .slice(0, 60);
  // git refuses a part that starts or ends with a dot or ends in .lock, and a
  // name ending in .json would read as a path when looked up.
  for (let previous = ''; previous !== name; ) {
    previous = name;
    name = name.replace(/^[-.]+|[-.]+$/g, '').replace(/\.(lock|json)$/, '');
  }
  return name;
}

export function matchesCase(id: string, entry: string): boolean {
  if (!entry.includes('/')) return id.startsWith(entry);
  return id === entry || id.startsWith(`${entry}/`);
}

export function recordName(record: Pick<BenchRecord, 'date' | 'todae'>, label?: string): string {
  const day = record.date.slice(0, 10);
  const short = record.todae.sha.slice(0, 7);
  const ref = slug(label ?? record.todae.ref);
  // A ref that is the SHA itself, short or full, would only repeat it.
  const isSha = ref.length >= 7 && record.todae.sha.startsWith(ref);
  return [day, isSha ? '' : ref, short].filter(Boolean).join('-');
}

export function assertRecord(value: unknown, source: string): asserts value is BenchRecord {
  const record = value as Partial<BenchRecord> | null;
  if (!record || typeof record !== 'object') throw new Error(`${source}: not a JSON object`);
  if (record.schema !== 1) throw new Error(`${source}: unknown record schema ${String(record.schema)}`);
  for (const key of ['name', 'date', 'todae', 'machine', 'browser', 'cases'] as const) {
    if (record[key] === undefined) throw new Error(`${source}: the record has no ${key}`);
  }
  if (!Array.isArray(record.cases)) throw new Error(`${source}: cases is not a list`);
}
