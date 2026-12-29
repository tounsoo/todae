// @vitest-environment jsdom
import '@tounsoo/todae/test-setup';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorkspaceSettingsExample from '../examples/recipes/workspace-settings/WorkspaceSettingsExample';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    delete (navigator as { clipboard?: unknown }).clipboard;
  }
  cleanup();
});

describe('Workspace settings recipe', () => {
  it('renders Contents navigation, validates reserved names and invalid hex/domains on repeat submit, updates ThemeProvider preview, saves with undo toast, and hands focus back on reset and save', async () => {
    render(<WorkspaceSettingsExample locale="en-US" />);

    expect(screen.getByRole('navigation', { name: 'Workspace settings sections' })).toBeTruthy();
    expect(screen.getByRole('meter', { name: 'Storage quota' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).toBeNull();

    const nameInput = screen.getByLabelText('Workspace name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'admin' } });
    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toBeTruthy();

    const saveButton = screen.getByRole('button', { name: 'Save changes' });
    fireEvent.click(saveButton);
    expect(screen.getByRole('group', { name: '1 problem to fix' })).toBeTruthy();

    fireEvent.click(saveButton);
    expect(screen.getByRole('group', { name: '1 problem to fix' })).toBeTruthy();

    const resetButton = screen.getByRole('button', { name: 'Reset' });
    resetButton.focus();
    fireEvent.click(resetButton);
    expect(nameInput.value).toBe('Northwind Studio');
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(nameInput));

    const domainInput = screen.getByLabelText('Allowed email domains');
    fireEvent.change(domainInput, { target: { value: 'not a domain' } });
    fireEvent.keyDown(domainInput, { key: 'Enter' });
    expect(screen.getByText(/Enter a valid domain/)).toBeTruthy();
    fireEvent.keyDown(domainInput, { key: 'Enter' });
    expect(screen.getByText(/Enter a valid domain/)).toBeTruthy();

    fireEvent.change(domainInput, { target: { value: 'northwind.example' } });
    fireEvent.keyDown(domainInput, { key: 'Enter' });
    expect(screen.getByText(/"northwind.example" is already/)).toBeTruthy();

    fireEvent.change(domainInput, { target: { value: 'ops.northwind.example' } });
    fireEvent.keyDown(domainInput, { key: 'Enter' });
    expect(screen.getByText('ops.northwind.example')).toBeTruthy();

    const accentInput = screen.getByLabelText('Brand accent') as HTMLInputElement;
    fireEvent.change(accentInput, { target: { value: '#1D4ED8' } });
    expect(screen.queryByText(/Enter a 3- or 6-digit/)).toBeNull();

    fireEvent.change(accentInput, { target: { value: 'zzzz' } });
    expect(screen.getByText('Enter a 3- or 6-digit hex color such as #1d4ed8.')).toBeTruthy();

    fireEvent.change(accentInput, { target: { value: '#0f766e' } });
    fireEvent.blur(accentInput);
    expect(screen.queryByText('Enter a 3- or 6-digit hex color such as #1d4ed8.')).toBeNull();

    const previewButton = screen.getByRole('button', { name: 'Primary action' });
    const previewProvider = previewButton.closest<HTMLElement>('[data-appearance]');
    expect(previewProvider?.style.getPropertyValue('--todae-color-accent-default')).toContain('oklch(');
    expect(previewProvider?.style.getPropertyValue('--todae-color-accent-hover')).toContain('oklch(');
    expect(previewProvider?.style.getPropertyValue('--todae-color-on-accent')).toContain('oklch(');

    fireEvent.click(screen.getByRole('radio', { name: 'Weekly digest' }));
    const ssoSwitch = screen.getByRole('switch', { name: 'Require SSO for new members' }) as HTMLInputElement;
    expect(ssoSwitch.checked).toBe(true);
    fireEvent.click(ssoSwitch);
    expect(ssoSwitch.checked).toBe(false);

    fireEvent.change(nameInput, { target: { value: 'Northwind Labs' } });
    const saveAfterEdit = screen.getByRole('button', { name: 'Save changes' });
    saveAfterEdit.focus();
    fireEvent.click(saveAfterEdit);
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(nameInput));
    expect(await screen.findByText('Workspace settings saved')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo save' }));
    expect(nameInput.value).toBe('Northwind Studio');
    expect(await screen.findByText('Previous settings restored')).toBeTruthy();
  });

  it('syncs Slider and NumberInput both ways, runs Progress export keeping focus, handles copy success and failure, and rotates key via alertdialog with synced inline and toast undo', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<WorkspaceSettingsExample locale="en-US" />);

    const slider = screen.getByRole('slider', { name: 'API rate limit slider' }) as HTMLInputElement;
    const numberInput = screen.getByLabelText('API rate limit (requests per minute)') as HTMLInputElement;
    expect(slider.value).toBe('120');
    expect(numberInput.value).toBe('120');

    fireEvent.change(slider, { target: { value: '240' } });
    expect(numberInput.value).toBe('240');

    fireEvent.click(screen.getByRole('button', { name: 'Increase API rate limit (requests per minute)' }));
    expect(slider.value).toBe('250');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    });
    expect(writeText).toHaveBeenCalledWith('todae_live_9f4a21c8e0b7');
    expect(await screen.findByText('API key copied')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copied' }));
    });
    expect(await screen.findByText('Copy failed')).toBeTruthy();

    const rotateTrigger = screen.getByRole('button', { name: 'Rotate key' });
    rotateTrigger.focus();
    fireEvent.click(rotateTrigger);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('todae_live_9f4a21c8e0b7')).toBeTruthy();

    fireEvent.click(rotateTrigger);
    const confirmButtons = screen.getAllByRole('button', { name: 'Rotate key' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]!);
    expect(screen.getByText('todae_live_3c8e74a1d5f2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore previous key' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Restore key' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Restore previous key' }));
    expect(screen.getByText('todae_live_9f4a21c8e0b7')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore key' })).toBeNull());

    vi.useFakeTimers();
    const exportButton = screen.getByRole('button', { name: 'Export JSON archive' });
    exportButton.focus();
    fireEvent.click(exportButton);
    expect(document.activeElement).toBe(exportButton);
    const progress = screen.getByRole('progressbar', { name: 'Workspace archive' }) as HTMLProgressElement;
    expect(progress.value).toBe(25);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(progress.value).toBe(100);
    expect(screen.getByText('Export complete: workspace-export.json (4.2 MB).')).toBeTruthy();
  });
});
