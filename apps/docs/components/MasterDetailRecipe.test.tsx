// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MasterDetailExample from '../examples/recipes/master-detail/MasterDetailExample';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('Master-detail recipe example', () => {
  it('renders split-pane Splitter with selectable Table rows, saves edits keeping focus, and guards unsaved changes on row switch', () => {
    vi.useFakeTimers();
    render(<MasterDetailExample />);

    expect(screen.getByRole('separator', { name: 'Resize queue and inspector panes' })).toBeTruthy();

    const firstRowBtn = screen.getByRole('button', { name: /ISS-104/ });
    const secondRowBtn = screen.getByRole('button', { name: /ISS-108/ });
    expect(firstRowBtn.getAttribute('aria-current')).toBe('true');

    const saveBtn = screen.getByRole('button', { name: 'Save' });
    expect(saveBtn.getAttribute('aria-disabled')).toBe('true');

    const summaryInput = screen.getByLabelText('Summary') as HTMLInputElement;
    fireEvent.change(summaryInput, { target: { value: 'Popover clips on narrow screens' } });
    expect(saveBtn.getAttribute('aria-disabled')).toBeNull();
    expect(screen.getByText('Unsaved')).toBeTruthy();

    fireEvent.click(secondRowBtn);
    const alertDialog = screen.getByRole('alertdialog');
    expect(within(alertDialog).getByText('Discard unsaved changes?')).toBeTruthy();

    fireEvent.click(within(alertDialog).getByRole('button', { name: 'Keep editing' }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(firstRowBtn.getAttribute('aria-current')).toBe('true');
    expect(summaryInput.value).toBe('Popover clips on narrow screens');

    saveBtn.focus();
    fireEvent.click(saveBtn);
    expect(saveBtn.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(saveBtn);
    expect(screen.queryByText('Unsaved')).toBeNull();
    expect(screen.getByRole('button', { name: /Popover clips on narrow screens/ })).toBeTruthy();

    fireEvent.click(secondRowBtn);
    expect(secondRowBtn.getAttribute('aria-current')).toBe('true');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('discards edits when confirmed in alertdialog, archives to next item, and preserves drafts across Drawer and Sheet modes', () => {
    vi.useFakeTimers();
    render(<MasterDetailExample />);

    const summaryInput = screen.getByLabelText('Summary') as HTMLInputElement;
    fireEvent.change(summaryInput, { target: { value: 'Draft kept across modes' } });

    fireEvent.click(screen.getByRole('button', { name: 'Drawer' }));
    const splitter = screen.getByRole('separator', { name: 'Resize queue and inspector panes' }).parentElement;
    expect(splitter?.getAttribute('data-show')).toBe('start');
    expect((screen.getByLabelText('Summary') as HTMLInputElement).value).toBe('Draft kept across modes');

    fireEvent.click(screen.getByRole('button', { name: 'Sheet' }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect((screen.getByLabelText('Summary') as HTMLInputElement).value).toBe('Draft kept across modes');

    const sheet = screen.getByRole('dialog');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    const confirmDialog = screen.getByRole('alertdialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Discard changes' }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Split' }));
    expect((screen.getByLabelText('Summary') as HTMLInputElement).value).toBe('Popover clips on 320px viewport');

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(screen.queryByRole('button', { name: /ISS-104/ })).toBeNull();
    expect(screen.getByRole('button', { name: /ISS-108/ }).getAttribute('aria-current')).toBe('true');
  });

  it('validates empty summary on submit and restores sample queue after archiving every issue', async () => {
    render(<MasterDetailExample />);

    const summaryInput = screen.getByLabelText('Summary') as HTMLInputElement;
    fireEvent.change(summaryInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a summary before saving.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Revert' }));
    expect(screen.queryByText('Enter a summary before saving.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(screen.getByText('Queue cleared')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Restore sample issues' }));
    expect(screen.getByRole('button', { name: /ISS-104/ })).toBeTruthy();
  });
});
