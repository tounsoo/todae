// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HomeShowcase } from './HomeShowcase';

afterEach(cleanup);

describe('HomeShowcase', () => {
  it('saves and cancels edits to workspace settings with status feedback', () => {
    render(<HomeShowcase locale="en" />);

    const input = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    const weekly = screen.getByRole('switch', { name: 'Weekly digest' }) as HTMLInputElement;
    const cancel = screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement;
    const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;

    expect(input.value).toBe('Acme Inc.');
    expect(weekly.checked).toBe(true);
    expect(cancel.disabled).toBe(true);
    expect(save.disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('');

    fireEvent.change(input, { target: { value: 'Northstar' } });
    fireEvent.click(weekly);
    expect(input.value).toBe('Northstar');
    expect(weekly.checked).toBe(false);
    expect(cancel.disabled).toBe(false);
    expect(save.disabled).toBe(false);

    fireEvent.click(cancel);
    expect(input.value).toBe('Acme Inc.');
    expect(weekly.checked).toBe(true);
    expect(cancel.disabled).toBe(true);
    expect(save.disabled).toBe(true);

    fireEvent.change(input, { target: { value: 'Seongsu Studio' } });
    fireEvent.click(save);
    expect(screen.getByRole('status').textContent).toBe('Saved');
    expect(cancel.disabled).toBe(true);
    expect(save.disabled).toBe(true);

    // Editing again clears the saved status and re-enables both actions.
    fireEvent.change(input, { target: { value: 'Seongsu Studio 2' } });
    expect(screen.getByRole('status').textContent).toBe('');
    expect(cancel.disabled).toBe(false);
    expect(save.disabled).toBe(false);

    fireEvent.click(cancel);
    expect(input.value).toBe('Seongsu Studio');
  });

  it('hides footer actions on read-only tabs', () => {
    render(<HomeShowcase locale="en" />);

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Members' }));
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Billing' }));
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Seats used' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'General' }));
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });
});
