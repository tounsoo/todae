export function pixels(value: string, basis: number): number {
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n)) return 0;
  return value.endsWith('%') ? (n * basis) / 100 : n;
}

export function layoutScale(drawn: number, laid: number): number {
  return laid > 0 && Math.abs(drawn - laid) > 1 ? drawn / laid : 1;
}
