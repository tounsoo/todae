// @vitest-environment jsdom
import '@tounsoo/todae/test-setup';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotificationCenterExample from '../examples/recipes/notification-center/NotificationCenterExample';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  cleanup();
});

describe('Notification center recipe', () => {
  it('opens via button or Shift+N, supports roving arrow keys, pushes Drilldown detail and preferences, and pops back on Escape before closing Popover', async () => {
    render(<NotificationCenterExample locale="en-US" />);

    const bell = screen.getByRole('button', { name: 'Notifications 2 unread' });
    fireEvent.click(bell);

    const dialog = screen.getByRole('dialog', { name: 'Notifications' });
    expect(dialog).toBeTruthy();

    const firstRow = screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ });
    const secondRow = screen.getByRole('button', { name: /^Approved pull request #602/ });
    firstRow.focus();
    fireEvent.keyDown(firstRow, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(secondRow);

    fireEvent.click(firstRow);
    expect(screen.getByText(/Can we check the APCA contrast/)).toBeTruthy();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.getByRole('tab', { name: /All \(4\)/ })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Notification preferences' }));
    const deploySwitch = screen.getByRole('switch', { name: 'Production deploy summaries' }) as HTMLInputElement;
    expect(deploySwitch.checked).toBe(false);
    fireEvent.click(deploySwitch);
    expect(deploySwitch.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Back to Notifications/ }));
    expect(screen.getByRole('tab', { name: /All \(4\)/ })).toBeTruthy();

    fireEvent.keyDown(document.body, { key: 'N', shiftKey: true });
    expect(dialog.hasAttribute('data-popover-open')).toBe(false);
    expect(bell.getAttribute('aria-expanded')).toBe('false');
  });

  it('archives via detail and Menu with Toast and inline undo, marks all read, refreshes through Skeleton loading, and restores empty inbox', async () => {
    render(<NotificationCenterExample locale="en-US" />);

    fireEvent.click(screen.getByRole('button', { name: 'Notifications 2 unread' }));

    fireEvent.click(screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(screen.queryByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeNull();
    expect(await screen.findByText('Notification archived')).toBeTruthy();

    const undoButtons = screen.getAllByRole('button', { name: 'Undo' });
    fireEvent.click(undoButtons[0]!);
    expect(screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh notifications' }));
    expect(screen.getByText('Loading notifications…')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByText('Loading notifications…')).toBeNull();
    vi.useRealTimers();

    fireEvent.click(screen.getByRole('tab', { name: 'Unread (0)' }));
    expect(screen.getByText('All caught up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeTruthy();
  });
});
