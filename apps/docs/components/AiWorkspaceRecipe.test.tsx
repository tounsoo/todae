// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiWorkspaceExample from '../examples/recipes/ai-workspace/AiWorkspaceExample';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('AI workspace recipe example', () => {
  it('renders split-pane Splitter with Conversation, Tabs, collapsible restore button, and streaming prompt updates preserving Send focus', () => {
    vi.useFakeTimers();
    render(<AiWorkspaceExample />);

    const handle = screen.getByRole('separator', { name: 'Resize chat and artifact panes' });
    expect(handle).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Artifact views' })).toBeTruthy();

    fireEvent.keyDown(handle, { key: 'Enter' });
    const restoreBtn = screen.getByRole('button', { name: 'Show chat' });
    fireEvent.click(restoreBtn);
    expect(screen.queryByRole('button', { name: 'Show chat' })).toBeNull();

    const promptInput = screen.getByLabelText('Prompt');
    const sendBtn = screen.getByRole('button', { name: 'Send' });
    expect(sendBtn.getAttribute('aria-disabled')).toBe('true');

    fireEvent.change(promptInput, { target: { value: 'Add compact badge' } });
    expect(sendBtn.getAttribute('aria-disabled')).toBeNull();

    sendBtn.focus();
    fireEvent.click(sendBtn);
    expect(sendBtn.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(sendBtn);
    expect(screen.getByText('Add compact badge')).toBeTruthy();

    const content = screen.getByRole('region', { name: 'Workspace conversation' }).querySelector('[aria-busy="true"]');
    expect(content).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText(/Updated artifact to revision 2/)).toBeTruthy();
    expect(screen.getByText('ReleaseStatusCard · rev 2')).toBeTruthy();
  });

  it('switches to Drilldown compact mode without losing state and navigates between chat and artifact views', () => {
    render(<AiWorkspaceExample />);

    const promptInput = screen.getByLabelText('Prompt');
    fireEvent.change(promptInput, { target: { value: 'Keep my draft' } });

    const compactToggle = screen.getByRole('button', { name: 'Compact (Drilldown)' });
    fireEvent.click(compactToggle);
    expect(screen.queryByRole('separator', { name: 'Resize chat and artifact panes' })).toBeNull();
    expect((screen.getByLabelText('Prompt') as HTMLTextAreaElement).value).toBe('Keep my draft');

    const openCode = screen.getByRole('button', { name: 'Open code' });
    fireEvent.click(openCode);
    const codeTab = screen.getByRole('tab', { name: 'Code' });
    expect(codeTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('region', { name: 'Generated component code' }).getAttribute('tabindex')).toBe('0');

    const backBtn = screen.getByRole('button', { name: /Chat/ });
    fireEvent.click(backBtn);
    expect((screen.getByLabelText('Prompt') as HTMLTextAreaElement).value).toBe('Keep my draft');
  });
});
