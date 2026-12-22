// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VirtualizedConversation from '../examples/recipes/virtualization/VirtualizedConversation';
import VirtualizedOptionList from '../examples/recipes/virtualization/VirtualizedOptionList';
import VirtualizedTable from '../examples/recipes/virtualization/VirtualizedTable';
import VirtualizedTree from '../examples/recipes/virtualization/VirtualizedTree';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('virtualization recipe examples', () => {
  it('virtualizes OptionList while keeping aria-setsize, aria-posinset, and pointer-scroll fallback in sync', () => {
    render(<VirtualizedOptionList />);
    const listbox = screen.getByRole('listbox', { name: 'Services' });
    const initialOptions = screen.getAllByRole('option');
    expect(initialOptions.length).toBeLessThan(30);
    expect(initialOptions[0]?.getAttribute('aria-setsize')).toBe('1000');
    expect(initialOptions[0]?.getAttribute('aria-posinset')).toBe('1');

    Object.defineProperty(listbox, 'scrollHeight', { value: 60000, configurable: true });
    Object.defineProperty(listbox, 'clientHeight', { value: 256, configurable: true });
    listbox.style.overflowY = 'auto';
    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this === listbox) {
        return { top: 0, bottom: 256, left: 0, right: 300, width: 300, height: 256, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
      }
      if (this.getAttribute('role') === 'option') {
        const pos = Number(this.getAttribute('aria-posinset') ?? '1');
        const top = (pos - 1) * 60 - listbox.scrollTop;
        return { top, bottom: top + 60, left: 0, right: 300, width: 300, height: 60, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
      }
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    try {
      listbox.scrollTop = 30000;
      fireEvent.scroll(listbox, { target: { scrollTop: 30000 } });
      expect(listbox.scrollTop).toBe(30000);
      const scrolledFallbackId = listbox.getAttribute('aria-activedescendant');
      expect(scrolledFallbackId).toBeTruthy();
      expect(Number(document.getElementById(scrolledFallbackId!)?.getAttribute('aria-posinset'))).toBeGreaterThan(400);

      fireEvent.keyDown(listbox, { key: 'Enter' });
      const fallbackActiveId = listbox.getAttribute('aria-activedescendant');
      expect(fallbackActiveId).toBeTruthy();
      const fallbackNode = document.getElementById(fallbackActiveId!);
      expect(fallbackNode).not.toBeNull();
      expect(fallbackNode?.getAttribute('aria-selected')).toBe('true');
      expect(Number(fallbackNode?.getAttribute('aria-posinset'))).toBeGreaterThan(400);

      fireEvent.keyDown(listbox, { key: 'End' });
      const endActiveId = listbox.getAttribute('aria-activedescendant');
      const endNode = document.getElementById(endActiveId!);
      expect(endNode?.getAttribute('aria-posinset')).toBe('1000');
      expect(endNode?.getAttribute('aria-setsize')).toBe('1000');
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('virtualizes Table with aria-rowcount, aria-rowindex, hidden spacers, scroll reset, and empty-state semantics', () => {
    const { container } = render(<VirtualizedTable />);
    const table = screen.getByRole('table');
    expect(table.getAttribute('aria-rowcount')).toBe('1001');
    const rows = screen.getAllByRole('row');
    expect(rows.length).toBeLessThan(30);
    expect(rows[0]?.getAttribute('aria-rowindex')).toBe('1');
    expect(rows[1]?.getAttribute('aria-rowindex')).toBe('2');

    const hiddenSpacers = container.querySelectorAll('tbody tr[aria-hidden="true"]');
    expect(hiddenSpacers.length).toBeGreaterThan(0);

    const scroller = screen.getByLabelText('Deployment events');
    scroller.scrollTop = 4400;
    fireEvent.scroll(scroller, { target: { scrollTop: 4400 } });
    expect(container.querySelectorAll('tbody tr[aria-hidden="true"]').length).toBe(2);

    const filter = screen.getByLabelText('Filter events');
    fireEvent.change(filter, { target: { value: 'EVT-0500' } });
    expect(scroller.scrollTop).toBe(0);
    expect(table.getAttribute('aria-rowcount')).toBe('2');
    expect(screen.getByText('EVT-0500')).toBeTruthy();

    fireEvent.change(filter, { target: { value: 'no-match-anywhere' } });
    expect(table.getAttribute('aria-rowcount')).toBeNull();
    expect(screen.getByText('No matching events')).toBeTruthy();
  });

  it('virtualizes Tree with ARIA hierarchy, boundary focus safety, and mounted tab stop fallback', () => {
    const { container } = render(
      <>
        <button type="button">Outside control</button>
        <VirtualizedTree />
      </>,
    );
    const items = screen.getAllByRole('treeitem');
    expect(items.length).toBeLessThan(30);
    expect(items[0]?.getAttribute('aria-level')).toBe('1');
    expect(items[0]?.getAttribute('aria-setsize')).toBe('25');
    expect(items[0]?.getAttribute('aria-posinset')).toBe('1');
    expect(items[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(items[1]?.getAttribute('aria-level')).toBe('2');
    expect(items[1]?.getAttribute('aria-setsize')).toBe('40');

    items[0]!.focus();
    fireEvent.keyDown(items[0]!, { key: 'ArrowUp' });
    const outside = screen.getByRole('button', { name: 'Outside control' });
    outside.focus();
    const viewport = container.querySelector('[role="tree"]')?.parentElement as HTMLElement;
    fireEvent.scroll(viewport, { target: { scrollTop: 1800 } });
    expect(document.activeElement).toBe(outside);

    const scrolledItems = screen.getAllByRole('treeitem');
    expect(scrolledItems.filter((item) => item.getAttribute('tabindex') === '0')).toHaveLength(1);

    scrolledItems[0]!.focus();
    fireEvent.keyDown(scrolledItems[0]!, { key: 'End' });
    const focused = document.activeElement as HTMLElement | null;
    expect(focused?.getAttribute('role')).toBe('treeitem');
    expect(focused?.textContent).toContain('pkg-25');
    expect(focused?.getAttribute('tabindex')).toBe('0');
  });

  it('virtualizes Conversation with feed ARIA positions, hidden spacers, and useStreamingStatus announcements', () => {
    vi.useFakeTimers();
    const { container } = render(<VirtualizedConversation />);
    const feed = container.querySelector('[role="feed"]');
    expect(feed).not.toBeNull();
    expect(feed?.querySelectorAll(':scope > div[aria-hidden="true"]').length).toBeGreaterThan(0);

    const articles = screen.getAllByRole('article');
    expect(articles.length).toBeLessThan(30);
    expect(articles.at(-1)?.getAttribute('aria-setsize')).toBe('500');
    expect(articles.at(-1)?.getAttribute('aria-posinset')).toBe('500');

    const streamBtn = screen.getByRole('button', { name: 'Stream reply' });
    fireEvent.click(streamBtn);
    expect(streamBtn.getAttribute('aria-disabled')).toBe('true');
    expect(feed?.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText(/501 messages mounted/)).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(feed?.getAttribute('aria-busy')).toBeNull();
    expect(streamBtn.getAttribute('aria-disabled')).toBeNull();
  });
});
