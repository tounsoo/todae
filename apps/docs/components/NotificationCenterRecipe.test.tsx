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
  it('opens via button or Alt+Shift+N, returns focus to bell, supports roving arrow keys, pushes detail and preferences, returns focus to preferences trigger, and resets cleanly on reopen', async () => {
    render(<NotificationCenterExample locale="en-US" />);

    const bell = screen.getByRole('button', { name: 'Notifications 2 unread' });
    fireEvent.keyDown(document.body, { key: 'N', altKey: true, shiftKey: true });

    const dialog = screen.getByRole('dialog', { name: 'Notifications' });
    expect(dialog.hasAttribute('data-popover-open')).toBe(true);

    const firstRow = screen.getByRole('button', { name: /Mentioned you in #design-tokens unread/ });
    const secondRow = screen.getByRole('button', { name: /Approved pull request #602 unread/ });
    firstRow.focus();
    fireEvent.keyDown(firstRow, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(secondRow);

    const prefsButton = screen.getByRole('button', { name: 'Notification preferences' });
    fireEvent.click(prefsButton);
    const deploySwitch = screen.getByRole('switch', { name: 'Production deploy summaries' }) as HTMLInputElement;
    expect(deploySwitch.checked).toBe(false);
    fireEvent.click(deploySwitch);
    expect(deploySwitch.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Back to Notifications/ }));
    await waitFor(() => expect(document.activeElement).toBe(prefsButton));

    fireEvent.click(firstRow);
    expect(screen.getByText(/Can we check the APCA contrast/)).toBeTruthy();

    fireEvent.keyDown(document.body, { key: 'N', altKey: true, shiftKey: true });
    expect(dialog.hasAttribute('data-popover-open')).toBe(false);
    expect(bell.getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => expect(document.activeElement).toBe(bell));

    fireEvent.click(bell);
    expect(screen.getByRole('tab', { name: /All \(4\)/ })).toBeTruthy();
  });

  it('handles Menu and detail removals with surgical Toast and inline undo, keeps focus on aria-disabled toolbar controls, refreshes via Skeleton, and restores an empty inbox', async () => {
    render(<NotificationCenterExample locale="en-US" />);

    fireEvent.click(screen.getByRole('button', { name: 'Notifications 2 unread' }));

    fireEvent.click(screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(screen.queryByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeNull();
    expect(await screen.findByText('Notification archived')).toBeTruthy();

    const refreshButton = screen.getByRole('button', { name: 'Refresh notifications' });
    const inlineUndo = screen.getAllByRole('button', { name: 'Undo' })[0]!;
    inlineUndo.focus();
    fireEvent.click(inlineUndo);
    expect(screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(refreshButton));
    await waitFor(() => expect(screen.queryByText('Notification archived')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Mentioned you in #design-tokens' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Snooze 1 hour' }));
    expect(screen.queryByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeNull();
    const secondRow = screen.getByRole('button', { name: /^Approved pull request #602/ });
    await waitFor(() => expect(document.activeElement).toBe(secondRow));
    expect(await screen.findByText('Snoozed for 1 hour')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Approved pull request #602' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mark as read' }));

    const toastUndo = screen.getAllByRole('button', { name: 'Undo' })[1]!;
    fireEvent.click(toastUndo);
    expect(screen.getByRole('button', { name: /^Mentioned you in #design-tokens/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Approved pull request #602 unread/ })).toBeNull();

    const markAllButton = screen.getByRole('button', { name: 'Mark all read' });
    markAllButton.focus();
    fireEvent.click(markAllButton);
    expect(markAllButton.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(markAllButton);

    vi.useFakeTimers();
    refreshButton.focus();
    fireEvent.click(refreshButton);
    expect(refreshButton.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(refreshButton);
    expect(screen.getByText('Loading notifications…')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByText('Loading notifications…')).toBeNull();
    vi.useRealTimers();

    for (const title of [
      'Mentioned you in #design-tokens',
      'Approved pull request #602',
      'Mentioned you in Release checklist',
      'Production docs deploy succeeded',
    ]) {
      fireEvent.click(screen.getByRole('button', { name: `Actions for ${title}` }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    }

    expect(screen.getByRole('heading', { level: 3, name: 'All caught up' })).toBeTruthy();
    const restoreButton = screen.getByRole('button', { name: 'Restore sample inbox' });
    restoreButton.focus();
    fireEvent.click(restoreButton);
    expect(screen.getByRole('button', { name: /Mentioned you in #design-tokens unread/ })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(refreshButton));
  });
});
