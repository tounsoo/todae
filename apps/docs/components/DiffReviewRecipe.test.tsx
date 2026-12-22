// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import DiffReviewExample from '../examples/recipes/diff-review/DiffReviewExample';

afterEach(() => {
  cleanup();
});

describe('diff review recipe example', () => {
  it('navigates across hunks with toolbar buttons and J/K while focusing hunk titles', () => {
    render(<DiffReviewExample />);
    const review = screen.getByRole('region', { name: 'Patch review' });
    const prevBtn = screen.getByRole('button', { name: 'Previous hunk' });
    const nextBtn = screen.getByRole('button', { name: 'Next hunk' });

    expect(prevBtn.getAttribute('aria-disabled')).toBe('true');
    expect(nextBtn.getAttribute('aria-disabled')).toBeNull();

    fireEvent.click(nextBtn);
    expect(document.activeElement?.textContent).toContain('Hunk 2 of 3');
    expect(prevBtn.getAttribute('aria-disabled')).toBeNull();

    fireEvent.keyDown(review, { key: 'j' });
    expect(document.activeElement?.textContent).toContain('Hunk 3 of 3');
    expect(nextBtn.getAttribute('aria-disabled')).toBe('true');

    fireEvent.keyDown(review, { key: 'k' });
    expect(document.activeElement?.textContent).toContain('Hunk 2 of 3');
  });

  it('toggles per-hunk accept/reject with aria-pressed and keeps focus on aria-disabled bulk buttons', () => {
    render(<DiffReviewExample />);
    const hunkToolbar = screen.getByRole('toolbar', { name: 'Hunk 1 in src/tokens/contrast.ts' });
    const acceptBtn = within(hunkToolbar).getByRole('button', { name: 'Accept' });
    const rejectBtn = within(hunkToolbar).getByRole('button', { name: 'Reject' });

    expect(acceptBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(acceptBtn);
    expect(acceptBtn.getAttribute('aria-pressed')).toBe('true');
    expect(rejectBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('1 of 3 reviewed')).toBeTruthy();

    fireEvent.click(acceptBtn);
    expect(acceptBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('0 of 3 reviewed')).toBeTruthy();

    const acceptAll = screen.getByRole('button', { name: 'Accept all' });
    acceptAll.focus();
    fireEvent.click(acceptAll);
    expect(acceptAll.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(acceptAll);
    expect(screen.getByText('3 of 3 reviewed')).toBeTruthy();

    const fileToolbar = screen.getByRole('toolbar', { name: 'Actions for src/tokens/contrast.ts' });
    fireEvent.click(within(fileToolbar).getByRole('button', { name: 'Reject file' }));
    expect(screen.getByText(/1 accepted · 2 rejected/)).toBeTruthy();
  });

  it('renders semantic ins/del diff lines with explicit +/- prefixes inside scrollable CodeBlock regions', () => {
    const { container } = render(<DiffReviewExample />);
    const insLines = container.querySelectorAll('pre code ins');
    const delLines = container.querySelectorAll('pre code del');
    expect(insLines.length).toBeGreaterThan(0);
    expect(delLines.length).toBeGreaterThan(0);
    for (const node of insLines) expect(node.textContent?.startsWith('+ ')).toBe(true);
    for (const node of delLines) expect(node.textContent?.startsWith('- ')).toBe(true);
    const codeRegion = screen.getByRole('region', { name: 'Diff for src/tokens/contrast.ts hunk 1' });
    expect(codeRegion.getAttribute('tabindex')).toBe('0');
  });
});
