import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STRINGS } from '../providers/strings.js';
import { StringsProvider } from '../providers/StringsProvider.js';
import { ko } from '../strings/ko.js';
import {
  useStreamingStatus,
  type UseStreamingStatusOptions,
  type UseStreamingStatusResult,
} from './useStreamingStatus.js';

const regions = () => document.querySelectorAll('[data-todae-announcer]');
const live = (politeness: 'polite' | 'assertive') =>
  document.querySelector<HTMLElement>(`[data-todae-announcer] [aria-live="${politeness}"]`)!;

const pendingAnnouncer = () =>
  (globalThis as unknown as Record<symbol, Record<string, ReturnType<typeof setTimeout>> | undefined>)[
    Symbol.for('todae.announcer.pending')
  ];

function Probe(props: UseStreamingStatusOptions & { onResult?: (res: UseStreamingStatusResult) => void }) {
  const { onResult, ...options } = props;
  const result = useStreamingStatus(options);
  onResult?.(result);
  return (
    <div data-testid="stream" {...result.getRegionProps()}>
      Stream output
    </div>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  for (const [key, id] of Object.entries(pendingAnnouncer() ?? {})) {
    clearTimeout(id);
    delete pendingAnnouncer()![key];
  }
  vi.useRealTimers();
  for (const node of regions()) node.remove();
});

function flushAnnouncer() {
  act(() => {
    vi.advanceTimersByTime(250);
  });
}

describe('useStreamingStatus', () => {
  it('stays silent on mount for idle, complete, stopped, and historical error phases', () => {
    render(<Probe status="idle" />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe('');
    expect(live('assertive').textContent).toBe('');
    expect(screen.getByTestId('stream').getAttribute('aria-busy')).toBeNull();

    cleanup();
    render(<Probe status="complete" completeMessage="Done" />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe('');

    cleanup();
    render(<Probe status="stopped" stoppedMessage="Stopped" />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe('');

    cleanup();
    render(<Probe status="error" errorMessage="Old failure" />);
    flushAnnouncer();
    expect(live('assertive').textContent).toBe('');
  });

  it('announces start and completion using StringsProvider defaults and toggles aria-busy', () => {
    const { rerender } = render(
      <StringsProvider strings={ko}>
        <Probe status="idle" />
      </StringsProvider>,
    );
    expect(screen.getByTestId('stream').getAttribute('aria-busy')).toBeNull();

    rerender(
      <StringsProvider strings={ko}>
        <Probe status="streaming" />
      </StringsProvider>,
    );
    expect(screen.getByTestId('stream').getAttribute('aria-busy')).toBe('true');
    flushAnnouncer();
    expect(live('polite').textContent).toBe(ko.messageStarted);

    rerender(
      <StringsProvider strings={ko}>
        <Probe status="complete" />
      </StringsProvider>,
    );
    expect(screen.getByTestId('stream').getAttribute('aria-busy')).toBeNull();
    flushAnnouncer();
    expect(live('polite').textContent).toBe(ko.messageFinished);
  });

  it('throttles rapid milestones with latest-wins coalescing and deduplicates repeated milestones', () => {
    const { rerender } = render(<Probe status="streaming" throttleMs={3000} />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    rerender(<Probe status="streaming" milestone="Searching docs" throttleMs={3000} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    rerender(<Probe status="streaming" milestone="Reading 4 files" throttleMs={3000} />);
    rerender(<Probe status="streaming" milestone="Drafting answer" throttleMs={3000} />);

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(live('polite').textContent).toBe('Drafting answer');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    live('polite').textContent = '';
    rerender(<Probe status="streaming" milestone="Drafting answer" throttleMs={3000} />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe('');
  });

  it('reschedules queued milestones when throttleMs is lowered mid-stream and supports throttleMs 0', () => {
    const { rerender } = render(<Probe status="streaming" throttleMs={10_000} />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    rerender(<Probe status="streaming" milestone="Step one" throttleMs={10_000} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    rerender(<Probe status="streaming" milestone="Step one" throttleMs={400} />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe('Step one');

    rerender(<Probe status="streaming" milestone="Step two" throttleMs={0} />);
    flushAnnouncer();
    expect(live('polite').textContent).toBe('Step two');
  });

  it('cancels queued milestones on terminal transitions and announces stopped or assertive error immediately', () => {
    const { rerender } = render(
      <Probe status="streaming" throttleMs={3000} stoppedMessage="Generation stopped" errorMessage="Request failed" />,
    );
    flushAnnouncer();
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    rerender(
      <Probe
        status="streaming"
        milestone="Running tool"
        throttleMs={3000}
        stoppedMessage="Generation stopped"
        errorMessage="Request failed"
      />,
    );
    rerender(
      <Probe
        status="stopped"
        milestone="Running tool"
        throttleMs={3000}
        stoppedMessage="Generation stopped"
        errorMessage="Request failed"
      />,
    );
    flushAnnouncer();
    expect(live('polite').textContent).toBe('Generation stopped');

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(live('polite').textContent).toBe('Generation stopped');

    rerender(
      <Probe status="idle" throttleMs={3000} stoppedMessage="Generation stopped" errorMessage="Request failed" />,
    );
    rerender(
      <Probe status="error" throttleMs={3000} stoppedMessage="Generation stopped" errorMessage="Idle failure" />,
    );
    flushAnnouncer();
    expect(live('assertive').textContent).toBe('Idle failure');

    rerender(
      <Probe status="streaming" throttleMs={3000} stoppedMessage="Generation stopped" errorMessage="Request failed" />,
    );
    rerender(
      <Probe
        status="streaming"
        milestone="Queued step"
        throttleMs={3000}
        stoppedMessage="Generation stopped"
        errorMessage="Request failed"
      />,
    );
    rerender(
      <Probe status="error" throttleMs={3000} stoppedMessage="Generation stopped" errorMessage="Request failed" />,
    );
    flushAnnouncer();
    expect(live('assertive').textContent).toBe('Request failed');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(live('polite').textContent).not.toBe('Queued step');
  });

  it('emits periodic heartbeats while streaming, falls back when startedMessage is empty, and silences on empty progressMessage', () => {
    let api!: UseStreamingStatusResult;
    const { rerender } = render(
      <Probe
        status="streaming"
        startedMessage=""
        heartbeatMs={5000}
        throttleMs={1000}
        onResult={(res) => {
          api = res;
        }}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(live('polite').textContent).toBe('');

    act(() => {
      api.announceMilestone('Calling search tool');
    });
    flushAnnouncer();
    expect(live('polite').textContent).toBe('Calling search tool');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(live('polite').textContent).toBe('Calling search tool');

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    live('polite').textContent = '';
    rerender(
      <Probe
        status="streaming"
        startedMessage=""
        progressMessage=""
        heartbeatMs={2000}
        throttleMs={1000}
      />,
    );
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(live('polite').textContent).toBe('');
  });

  it('recovers queued milestones across StrictMode remounts, cleans up timers on unmount, and renders safely on the server', () => {
    const html = renderToString(<Probe status="streaming" milestone="Server check" />);
    expect(html).toContain('aria-busy="true"');

    const { unmount } = render(
      <StrictMode>
        <Probe status="streaming" milestone="Checking types" throttleMs={2000} heartbeatMs={4000} />
      </StrictMode>,
    );
    flushAnnouncer();
    expect(live('polite').textContent).toBe(DEFAULT_STRINGS.messageStarted);

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(live('polite').textContent).toBe('Checking types');

    unmount();
    live('polite').textContent = '';
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(live('polite').textContent).toBe('');
  });
});
