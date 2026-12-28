import { useId } from 'react';

export function domSafe(value: string): string {
  return value.replace(/[^A-Za-z0-9-]/gu, (char) => `_${char.codePointAt(0)!.toString(16)}_`);
}

export function useDomId(): string {
  return useId().replace(/[^A-Za-z0-9_-]/gu, '');
}
