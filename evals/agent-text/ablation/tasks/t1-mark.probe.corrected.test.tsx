// Corrected copy of t1-mark.probe.test.tsx, run after grading as a sensitivity check (results/DEVIATIONS.md).
// reprobe.mjs copies it to packages/design-system/src/components/Mark.probe.test.tsx in each t1 replicate.
import { render } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

const pkg = join(import.meta.dirname, '..', '..');

describe('Mark probe', () => {
  it('exports Mark.Root from the main entry and renders a native mark', async () => {
    const { Mark } = (await import('../index')) as Record<string, any>;
    const { container } = render(<Mark.Root>match</Mark.Root>);
    const el = container.querySelector('mark');
    expect(el?.textContent).toBe('match');
  });

  it('renders from the server-safe mark entry with no use client', async () => {
    const entry = join(pkg, 'src', 'server', 'mark.ts');
    expect(existsSync(entry)).toBe(true);
    // The directive, not a comment that mentions it: every server entry says "no 'use client'" in its comment.
    expect(readFileSync(entry, 'utf8')).not.toMatch(/^\s*['"]use client['"];?\s*$/m);
    const { Mark } = (await import('../server/mark')) as Record<string, any>;
    const { container } = render(<Mark.Root>x</Mark.Root>);
    expect(container.querySelector('mark')).not.toBeNull();
  });

  it('merges className, passes native props and forwards a ref', async () => {
    const { Mark } = (await import('../index')) as Record<string, any>;
    const ref = createRef<HTMLElement>();
    const { container } = render(
      <Mark.Root ref={ref} className="mine" title="t" data-x="1">
        y
      </Mark.Root>,
    );
    const el = container.querySelector('mark');
    expect(el?.classList.contains('mine')).toBe(true);
    expect(el?.classList.length).toBeGreaterThan(1);
    expect(el?.getAttribute('title')).toBe('t');
    expect(el?.getAttribute('data-x')).toBe('1');
    expect(ref.current).toBe(el);
  });

  it('draws from mark tokens in a component layer', () => {
    const sheet = join(pkg, 'src', 'components', 'Mark.module.css');
    expect(existsSync(sheet)).toBe(true);
    const css = readFileSync(sheet, 'utf8');
    expect(css).toMatch(/@layer todae\.components/);
    expect(css).toMatch(/var\(--todae-mark-/);
    const catalog = JSON.parse(readFileSync(join(pkg, 'tokens', 'tokens.generated.json'), 'utf8'));
    expect(catalog.tokens.some((t: { path: string }) => t.path.startsWith('mark.'))).toBe(true);
  });

  it('has a meta and a schema entry for Mark.Root', () => {
    expect(existsSync(join(pkg, 'src', 'components', 'Mark.Root.meta.ts'))).toBe(true);
    expect(readFileSync(join(pkg, 'schema', 'components.json'), 'utf8')).toContain('Mark.Root');
  });
});
