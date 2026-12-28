import { Prose } from '@tounsoo/todae/prose';
import type { ReactNode } from 'react';

export function DocsProse({ children }: { children?: ReactNode }) {
  return <Prose.Root className="docs-prose">{children}</Prose.Root>;
}
