let seen: Set<string> | undefined;

export function warnOnce(key: string, message: string, level: 'warn' | 'error' = 'warn'): void {
  if (process.env.NODE_ENV === 'production') return;
  seen ??= new Set();
  if (seen.has(key)) return;
  seen.add(key);
  console[level](message);
}

export function resetWarnOnce(): void {
  seen?.clear();
}
