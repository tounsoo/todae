// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { A2uiSandbox } from './A2uiSandbox';

const pathname = vi.hoisted(() => ({ current: '/guides/a2ui' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

afterEach(() => {
  pathname.current = '/guides/a2ui';
  cleanup();
});

function renderSandbox(locale: 'en' | 'ko' = 'en') {
  pathname.current = locale === 'ko' ? '/ko/guides/a2ui' : '/guides/a2ui';
  return render(<A2uiSandbox />);
}

describe('A2uiSandbox', () => {
  it('renders the default Welcome surface with vertical Separator, updates two-way bindings, and logs actions', () => {
    renderSandbox();
    const preview = screen.getByRole('region', { name: 'Live Todae preview' });
    expect(within(preview).getByText('Welcome to Todae')).toBeTruthy();

    const separators = within(preview).getAllByRole('separator');
    expect(separators.some((el) => el.getAttribute('aria-orientation') === 'vertical')).toBe(true);

    const headlineInput = within(preview).getByLabelText('Headline');
    fireEvent.change(headlineInput, { target: { value: 'Ship A2UI live' } });
    expect(within(preview).getByText('Ship A2UI live')).toBeTruthy();

    fireEvent.click(within(preview).getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('status').textContent).toContain('save');
    expect(screen.getByText('main · save({"title":"Ship A2UI live"})')).toBeTruthy();
  });

  it('switches presets, appearance, density, and samples cleanly', () => {
    renderSandbox();
    const preview = screen.getByRole('region', { name: 'Live Todae preview' });

    fireEvent.change(screen.getByLabelText('Brand preset'), { target: { value: 'anvil' } });
    expect(preview.getAttribute('data-preset')).toBe('anvil');
    expect(preview.style.getPropertyValue('--todae-color-accent-default')).toBe('oklch(0.532 0.198 258)');

    fireEvent.click(within(screen.getByRole('group', { name: 'Appearance' })).getByRole('button', { name: 'dark' }));
    expect(preview.getAttribute('data-appearance')).toBe('dark');

    fireEvent.click(within(screen.getByRole('group', { name: 'Density' })).getByRole('button', { name: 'compact' }));
    expect(preview.getAttribute('data-density')).toBe('compact');

    fireEvent.change(screen.getByLabelText('Sample surface'), { target: { value: 'deploy' } });
    expect(within(preview).getByText('Schedule rollout')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Sample surface'), { target: { value: 'review' } });
    fireEvent.click(within(preview).getByRole('button', { name: 'Approve…' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('reports invalid JSON via role="alert" without clearing the last valid preview', () => {
    renderSandbox();
    const editor = screen.getByLabelText('A2UI v1.0 messages (JSON)');
    fireEvent.change(editor, { target: { value: '{not valid json' } });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(editor.getAttribute('aria-invalid')).toBe('true');
    const preview = screen.getByRole('region', { name: 'Live Todae preview' });
    expect(within(preview).getByText('Welcome to Todae')).toBeTruthy();
  });

  it('localizes sandbox controls in Korean', () => {
    renderSandbox('ko');
    expect(screen.getByRole('region', { name: 'Todae 실시간 미리보기' })).toBeTruthy();
    expect(screen.getByLabelText('A2UI v1.0 메시지 (JSON)')).toBeTruthy();
  });
});
