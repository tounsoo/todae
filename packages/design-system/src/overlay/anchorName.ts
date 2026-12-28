import type { CSSProperties } from 'react';

export function anchorTriggerStyle(variable: string, name: string, existing?: CSSProperties): CSSProperties {
  return {
    ...existing,
    [variable as string]: name,
    anchorName: mergeAnchorNames(existing?.anchorName, name),
  } as CSSProperties;
}

export function anchoredContentStyle(variable: string, name: string): CSSProperties {
  return { [variable]: name, positionAnchor: name } as CSSProperties;
}

// The names in an `anchor-name` value, other than `none` and `name`.
function otherNames(existing: string | undefined, name: string): string[] {
  return (existing ?? '')
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '' && n !== 'none' && n !== name);
}

export function mergeAnchorNames(existing: string | undefined, name: string): string {
  return [...otherNames(existing, name), name].join(', ');
}

export function removeAnchorName(existing: string | undefined, name: string): string {
  return otherNames(existing, name).join(', ');
}
