// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FileExplorerExample from '../examples/recipes/file-explorer/FileExplorerExample';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('File explorer recipe example', () => {
  it('syncs Tree selection with Breadcrumbs, preserves expanded state on inline rename, and validates empty, slash, dot-only, and duplicate names', () => {
    render(<FileExplorerExample />);

    expect(screen.getByRole('tree', { name: 'Workspace files' })).toBeTruthy();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Current path' });
    expect(within(breadcrumbs).getByText('Button.tsx').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('region', { name: 'Contents of Button.tsx' }).getAttribute('tabindex')).toBe('0');

    fireEvent.click(within(breadcrumbs).getByRole('link', { name: 'components' }));
    expect(within(breadcrumbs).getByText('components').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('list', { name: 'Contents of components' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const renameInput = screen.getByLabelText('Item name') as HTMLInputElement;

    fireEvent.change(renameInput, { target: { value: '   ' } });
    expect(screen.getByText('Enter a file or folder name.')).toBeTruthy();

    fireEvent.change(renameInput, { target: { value: 'a/b' } });
    expect(screen.getByText('Names cannot contain slashes or dots only.')).toBeTruthy();

    fireEvent.change(renameInput, { target: { value: '...' } });
    expect(screen.getByText('Names cannot contain slashes or dots only.')).toBeTruthy();

    fireEvent.change(renameInput, { target: { value: 'hooks' } });
    expect(screen.getByText('"hooks" already exists in this folder.')).toBeTruthy();

    fireEvent.change(renameInput, { target: { value: 'ui' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });
    expect(within(breadcrumbs).getByText('ui').getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('treeitem', { name: /ui/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('opens menu via Shift+F10 and visible Menu.Trigger, restores focus on cancel, validates New file, and confirms folder delete', async () => {
    vi.useFakeTimers();
    render(<FileExplorerExample />);

    const readmeItem = screen.getByRole('treeitem', { name: 'README.md' });
    fireEvent.keyDown(readmeItem, { key: 'F10', shiftKey: true, ctrlKey: true });
    expect(screen.queryByRole('menuitem')).toBeNull();

    fireEvent.keyDown(readmeItem, { key: 'F10', shiftKey: true });
    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Rename' })).toBeTruthy();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Current path' });
    expect(within(breadcrumbs).getByText('README.md').getAttribute('aria-current')).toBe('page');

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'New file' }));
    const cancelDialog = screen.getByRole('dialog');
    fireEvent.click(within(cancelDialog).getByRole('button', { name: 'Cancel' }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(async () => {
      await Promise.resolve();
    });
    const menuTrigger = screen.getByRole('button', { name: 'Actions for README.md' });
    expect(document.activeElement).toBe(menuTrigger);

    fireEvent.click(menuTrigger);
    const triggerMenu = screen.getByRole('menu');
    fireEvent.click(within(triggerMenu).getByRole('menuitem', { name: 'New file' }));
    const dialog = screen.getByRole('dialog');
    const nameInput = within(dialog).getByLabelText('File name') as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: 'README.md' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create file' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(within(dialog).getByText('"README.md" already exists in this folder.')).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: 'CHANGELOG.md' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create file' }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(within(breadcrumbs).getByText('CHANGELOG.md').getAttribute('aria-current')).toBe('page');
    expect(document.activeElement?.textContent).toBe('CHANGELOG.md');

    const tokensItem = screen.getByRole('treeitem', { name: /tokens/ });
    fireEvent.contextMenu(tokensItem);
    const contextMenu = screen.getByRole('menu');
    fireEvent.click(within(contextMenu).getByRole('menuitem', { name: 'Delete' }));
    const alertDialog = screen.getByRole('alertdialog');
    expect(within(alertDialog).getByText(/1 nested item/)).toBeTruthy();
    fireEvent.click(within(alertDialog).getByRole('button', { name: 'Delete' }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('treeitem', { name: /tokens/ })).toBeNull();
    expect(document.activeElement?.tagName).toBe('H3');
  });

  it('toggles collapsible sidebar, empties workspace keeping Delete aria-disabled, and restores sample files', async () => {
    vi.useFakeTimers();
    render(<FileExplorerExample />);

    const toggleBtn = screen.getByRole('button', { name: 'Hide explorer' });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: 'Show explorer' }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Show explorer' }));
    expect(screen.getByRole('button', { name: 'Hide explorer' }).getAttribute('aria-expanded')).toBe('true');

    const deleteSelectedRoot = async (pattern: RegExp) => {
      fireEvent.contextMenu(screen.getByRole('treeitem', { name: pattern }));
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Delete' }));
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
      act(() => {
        vi.advanceTimersByTime(300);
      });
      await act(async () => {
        await Promise.resolve();
      });
    };

    await deleteSelectedRoot(/^src/);
    await deleteSelectedRoot(/^tokens/);
    await deleteSelectedRoot(/^README\.md$/);

    expect(screen.getByText('No files')).toBeTruthy();
    const toolbar = screen.getByRole('toolbar', { name: 'Selected item actions' });
    expect(within(toolbar).getByRole('button', { name: 'Delete' }).getAttribute('aria-disabled')).toBe('true');

    const restoreBtn = screen.getByRole('button', { name: 'Restore sample files' });
    expect(document.activeElement).toBe(restoreBtn);
    fireEvent.click(restoreBtn);
    expect(screen.getByRole('treeitem', { name: 'README.md' })).toBeTruthy();
  });
});
