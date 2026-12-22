// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { A2uiSandbox } from './A2uiSandbox';

const pathname = vi.hoisted(() => ({ current: '/guides/a2ui' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

afterEach(() => {
  pathname.current = '/guides/a2ui';
  cleanup();
  for (const node of document.querySelectorAll('[data-todae-announcer]')) node.remove();
});

function renderSandbox(locale: 'en' | 'ko' = 'en') {
  pathname.current = locale === 'ko' ? '/ko/guides/a2ui' : '/guides/a2ui';
  return render(<A2uiSandbox />);
}

describe('A2uiSandbox', () => {
  it('renders Welcome with vertical Separator, phrasing button label, live two-way binding, announcer, and focus-safe Clear', async () => {
    renderSandbox();
    const preview = screen.getByRole('region', { name: 'Live Todae preview' });
    expect(within(preview).getByText('Welcome to Todae')).toBeTruthy();
    expect(preview.querySelector('button p')).toBeNull();

    const separators = within(preview).getAllByRole('separator');
    expect(separators.some((el) => el.getAttribute('aria-orientation') === 'vertical')).toBe(true);

    const headlineInput = within(preview).getByLabelText('Headline');
    fireEvent.change(headlineInput, { target: { value: 'Ship A2UI live' } });
    expect(within(preview).getByText('Ship A2UI live')).toBeTruthy();

    fireEvent.click(within(preview).getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Recorded action save on surface main.')).toBeTruthy();
    expect(screen.getByText('main · save({"title":"Ship A2UI live"})')).toBeTruthy();

    const clearButton = screen.getByRole('button', { name: 'Clear' });
    clearButton.focus();
    fireEvent.click(clearButton);
    expect(clearButton.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(clearButton);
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
    const summaryTab = within(preview).getByRole('tab', { name: 'Summary' });
    const reviewersTab = within(preview).getByRole('tab', { name: 'Reviewers' });
    for (let i = 0; i < 20; i++) {
      fireEvent.click(reviewersTab);
      expect(within(preview).getByLabelText('Assign reviewers')).toBeTruthy();
      fireEvent.click(summaryTab);
      expect(within(preview).getByText('14 components mapped to Todae primitives')).toBeTruthy();
    }

    const approveTrigger = within(preview).getByRole('button', { name: 'Approve…' });
    expect(approveTrigger.getAttribute('aria-haspopup')).toBe('dialog');
    for (let i = 0; i < 5; i++) {
      fireEvent.click(approveTrigger);
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    }
    expect(within(preview).getByRole('button', { name: 'Approve…' })).toBeTruthy();
  });

  it('updates live on valid JSON edits, preserves live bound edits across invalid JSON, and wraps non-button modal triggers', () => {
    renderSandbox();
    const preview = screen.getByRole('region', { name: 'Live Todae preview' });
    const editor = screen.getByLabelText('A2UI v1.0 messages (JSON)');

    fireEvent.change(within(preview).getByLabelText('Headline'), { target: { value: 'Edited live title' } });
    fireEvent.change(editor, { target: { value: '{not valid json' } });

    expect(editor.getAttribute('aria-invalid')).toBe('true');
    const errorId = editor.getAttribute('aria-describedby');
    expect(errorId && document.getElementById(errorId)?.textContent).toBeTruthy();
    expect(within(preview).getByText('Edited live title')).toBeTruthy();

    const customSurface = JSON.stringify([
      { version: '1.0', createSurface: { surfaceId: 'custom' } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'custom',
          components: [
            { id: 'root', component: 'Column', children: ['modal', 'bad-img', 'unknown', 'cycle'] },
            { id: 'modal', component: 'Modal', title: 'Inspect', trigger: 'trigger-text', content: 'modal-copy' },
            { id: 'trigger-text', component: 'Text', text: 'Open details' },
            { id: 'modal-copy', component: 'Text', text: 'Modal body content' },
            { id: 'bad-img', component: 'Image', url: 'javascript:alert(1)', description: 'Unsafe' },
            { id: 'unknown', component: 'Sparkline' },
            { id: 'cycle', component: 'Card', child: 'cycle' },
          ],
        },
      },
    ]);
    fireEvent.change(editor, { target: { value: customSurface } });

    expect(editor.getAttribute('aria-invalid')).toBeNull();
    expect(preview.querySelector('img')).toBeNull();
    expect(within(preview).getByText('Unsupported component: Sparkline')).toBeTruthy();
    expect(within(preview).getByText('Cycle detected at component "cycle".')).toBeTruthy();

    const triggerButton = within(preview).getByRole('button', { name: 'Open details' });
    expect(triggerButton.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(triggerButton);
    expect(screen.getByRole('dialog', { name: 'Inspect' })).toBeTruthy();
  });

  it('localizes sandbox controls in Korean with accurate lang attributes', () => {
    renderSandbox('ko');
    expect(screen.getByRole('region', { name: 'Todae 실시간 미리보기' })).toBeTruthy();
    const editor = screen.getByLabelText('A2UI v1.0 메시지 (JSON)');
    fireEvent.change(editor, { target: { value: '{broken' } });
    const errorId = editor.getAttribute('aria-describedby')!;
    expect(document.getElementById(errorId)?.getAttribute('lang')).toBe('en');

    fireEvent.change(editor, {
      target: { value: JSON.stringify([{ version: '1.0', updateDataModel: { surfaceId: 'missing', value: {} } }]) },
    });
    const warning = document.querySelector<HTMLElement>('.a2ui-warnings')!;
    expect(warning.getAttribute('lang')).toBeNull();
    expect(warning.querySelector('span[lang="en"]')?.textContent).toContain('missing');
  });
});
