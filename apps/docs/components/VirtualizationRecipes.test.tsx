// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import VirtualizedConversation from '../examples/recipes/virtualization/VirtualizedConversation';
import VirtualizedOptionList from '../examples/recipes/virtualization/VirtualizedOptionList';
import VirtualizedTable from '../examples/recipes/virtualization/VirtualizedTable';
import VirtualizedTree from '../examples/recipes/virtualization/VirtualizedTree';

afterEach(() => {
  cleanup();
});

describe('virtualization recipe examples', () => {
  it('virtualizes OptionList while keeping aria-setsize, aria-posinset, and mounted aria-activedescendant', () => {
    render(<VirtualizedOptionList />);
    const listbox = screen.getByRole('listbox', { name: 'Services' });
    const initialOptions = screen.getAllByRole('option');
    expect(initialOptions.length).toBeLessThan(30);
    expect(initialOptions[0]?.getAttribute('aria-setsize')).toBe('1000');
    expect(initialOptions[0]?.getAttribute('aria-posinset')).toBe('1');

    fireEvent.keyDown(listbox, { key: 'End' });
    const activeId = listbox.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    const activeNode = document.getElementById(activeId!);
    expect(activeNode).not.toBeNull();
    expect(activeNode?.getAttribute('aria-posinset')).toBe('1000');
    expect(activeNode?.getAttribute('aria-setsize')).toBe('1000');

    fireEvent.keyDown(listbox, { key: 'Enter' });
    expect(activeNode?.getAttribute('aria-selected')).toBe('true');
  });

  it('virtualizes Table with aria-rowcount, aria-rowindex, hidden spacers, and filter reset', () => {
    render(<VirtualizedTable />);
    const table = screen.getByRole('table');
    expect(table.getAttribute('aria-rowcount')).toBe('1001');
    const rows = screen.getAllByRole('row');
    expect(rows.length).toBeLessThan(30);
    expect(rows[0]?.getAttribute('aria-rowindex')).toBe('1');
    expect(rows[1]?.getAttribute('aria-rowindex')).toBe('2');

    const filter = screen.getByLabelText('Filter events');
    fireEvent.change(filter, { target: { value: 'EVT-0500' } });
    expect(table.getAttribute('aria-rowcount')).toBe('2');
    expect(screen.getByText('EVT-0500')).toBeTruthy();
  });

  it('virtualizes Tree with aria-level, aria-setsize, aria-posinset, keyboard focus transfer, and mounted tab stop', () => {
    render(<VirtualizedTree />);
    const items = screen.getAllByRole('treeitem');
    expect(items.length).toBeLessThan(30);
    expect(items[0]?.getAttribute('aria-level')).toBe('1');
    expect(items[0]?.getAttribute('aria-setsize')).toBe('25');
    expect(items[0]?.getAttribute('aria-posinset')).toBe('1');
    expect(items[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(items[1]?.getAttribute('aria-level')).toBe('2');
    expect(items[1]?.getAttribute('aria-setsize')).toBe('40');

    items[0]!.focus();
    fireEvent.keyDown(items[0]!, { key: 'End' });
    const focused = document.activeElement as HTMLElement | null;
    expect(focused?.getAttribute('role')).toBe('treeitem');
    expect(focused?.textContent).toContain('pkg-25');
    expect(focused?.getAttribute('tabindex')).toBe('0');
  });

  it('virtualizes Conversation with feed ARIA positions and non-duplicate streaming status', () => {
    render(<VirtualizedConversation />);
    const articles = screen.getAllByRole('article');
    expect(articles.length).toBeLessThan(30);
    expect(articles.at(-1)?.getAttribute('aria-setsize')).toBe('500');
    expect(articles.at(-1)?.getAttribute('aria-posinset')).toBe('500');

    const streamBtn = screen.getByRole('button', { name: 'Stream reply' });
    fireEvent.click(streamBtn);
    expect(streamBtn.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(/501 messages mounted/)).toBeTruthy();
  });
});
