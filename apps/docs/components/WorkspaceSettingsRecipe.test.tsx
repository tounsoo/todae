// @vitest-environment jsdom
import '@tounsoo/todae/test-setup';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorkspaceSettingsExample from '../examples/recipes/workspace-settings/WorkspaceSettingsExample';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  cleanup();
});

describe('Workspace settings recipe', () => {
  it('renders Contents navigation, validates reserved names and invalid hex/domains, saves with undo toast, and hands focus back on reset', async () => {
    render(<WorkspaceSettingsExample locale="en-US" />);

    expect(screen.getByRole('navigation', { name: 'Workspace settings sections' })).toBeTruthy();
    expect(screen.getByRole('meter', { name: 'Storage quota' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).toBeNull();

    const nameInput = screen.getByLabelText('Workspace name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'admin' } });
    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getAllByText('The workspace name "admin" is reserved.').length).toBeGreaterThan(0);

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

    fireEvent.change(domainInput, { target: { value: 'ops.northwind.example' } });
    fireEvent.keyDown(domainInput, { key: 'Enter' });
    expect(screen.getByText('ops.northwind.example')).toBeTruthy();

    const accentInput = screen.getByLabelText('Brand accent') as HTMLInputElement;
    fireEvent.change(accentInput, { target: { value: 'zzzz' } });
    fireEvent.blur(accentInput);
    expect(screen.getByText('Enter a 3- or 6-digit hex color such as #1d4ed8.')).toBeTruthy();

    fireEvent.change(accentInput, { target: { value: '#0f766e' } });
    fireEvent.blur(accentInput);
    expect(screen.getByText('#0f766e')).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: 'Northwind Labs' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).toBeNull();
    expect(screen.getByText('Workspace settings saved')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo save' }));
    expect(nameInput.value).toBe('Northwind Studio');
    expect(screen.getByText('Previous settings restored')).toBeTruthy();
  });

  it('syncs Slider and NumberInput, runs Progress export, copies key via useClipboard, and rotates key via alertdialog with inline and toast undo', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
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

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    });
    expect(writeText).toHaveBeenCalledWith('todae_live_9f4a21c8e0b7');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Rotate key' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    const confirmButtons = screen.getAllByRole('button', { name: 'Rotate key' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]!);
    expect(screen.getByText('todae_live_3c8e74a1d5f2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore previous key' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore key' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Restore previous key' }));
    expect(screen.getByText('todae_live_9f4a21c8e0b7')).toBeTruthy();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Export JSON archive' }));
    const progress = screen.getByRole('progressbar', { name: 'Workspace archive' }) as HTMLProgressElement;
    expect(progress.value).toBe(25);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(progress.value).toBe(100);
    expect(screen.getByText('Export complete: workspace-export.json (4.2 MB).')).toBeTruthy();
  });
});
