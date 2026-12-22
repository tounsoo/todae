import { useCallback, useEffect, useRef } from 'react';
import { useStrings } from '../providers/StringsProvider.js';
import { useAnnouncer } from './useAnnouncer.js';

export type StreamingPhase = 'idle' | 'streaming' | 'complete' | 'stopped' | 'error';

export type UseStreamingStatusOptions = {
  /** Current lifecycle phase of the streaming response. */
  status: StreamingPhase;
  /** Current milestone or step label, announced politely at most once per `throttleMs` while `status` is `"streaming"`. */
  milestone?: string;
  /** Minimum milliseconds between polite milestone announcements while streaming. Default 3000. */
  throttleMs?: number;
  /** Milliseconds between periodic polite progress reminders when no announcement has fired while streaming. Default `false`. */
  heartbeatMs?: number | false;
  /** Read politely when `status` enters `"streaming"`. Default is the `messageStarted` string from StringsProvider. An empty string reads nothing. */
  startedMessage?: string;
  /** Read politely on each heartbeat while streaming. Default is non-empty `startedMessage`, or `messageStarted` from StringsProvider. An empty string reads nothing. */
  progressMessage?: string;
  /** Read politely when `status` leaves `"streaming"` into `"complete"`. Default is the `messageFinished` string from StringsProvider. An empty string reads nothing. */
  completeMessage?: string;
  /** Read politely when `status` leaves `"streaming"` into `"stopped"`. Silent unless provided. */
  stoppedMessage?: string;
  /** Read assertively when `status` transitions into `"error"`. Silent unless provided. */
  errorMessage?: string;
};

export type UseStreamingStatusRegionProps = {
  'aria-busy'?: true;
};

export type UseStreamingStatusResult = {
  /** Announces a polite milestone while `status` is `"streaming"`, sharing the `throttleMs` window and latest-wins coalescing with `options.milestone`. */
  announceMilestone: (message: string) => void;
  /** Returns `{ 'aria-busy': true }` while `status` is `"streaming"` and `{}` otherwise. Spread onto the streaming content container. */
  getRegionProps: () => UseStreamingStatusRegionProps;
};

const DEFAULT_THROTTLE_MS = 3000;
const MAX_DELAY = 2_147_483_647;

function validDelay(ms: number | false | undefined): number | null {
  if (ms === false || ms === undefined || !Number.isFinite(ms) || ms <= 0 || ms > MAX_DELAY) return null;
  return ms;
}

function normalizedThrottle(ms: number | undefined): number {
  if (ms === undefined || !Number.isFinite(ms)) return DEFAULT_THROTTLE_MS;
  if (ms <= 0) return 0;
  return Math.min(ms, MAX_DELAY);
}

/**
 * Announces streaming response lifecycle transitions and throttled milestones
 * through `useAnnouncer` without turning the streaming container into a live
 * region that reads every incoming token.
 */
export function useStreamingStatus(options: UseStreamingStatusOptions): UseStreamingStatusResult {
  const {
    status,
    milestone,
    throttleMs = DEFAULT_THROTTLE_MS,
    heartbeatMs = false,
    startedMessage,
    progressMessage,
    completeMessage,
    stoppedMessage,
    errorMessage,
  } = options;

  const strings = useStrings();
  const announce = useAnnouncer();

  const resolvedStarted = startedMessage ?? strings.messageStarted;
  const resolvedProgress = progressMessage ?? (startedMessage?.trim() ? startedMessage : strings.messageStarted);
  const resolvedComplete = completeMessage ?? strings.messageFinished;
  const effectiveThrottleMs = normalizedThrottle(throttleMs);
  const effectiveHeartbeatMs = validDelay(heartbeatMs);

  const current = {
    status,
    throttleMs: effectiveThrottleMs,
    heartbeatMs: effectiveHeartbeatMs,
    startedMessage: resolvedStarted,
    progressMessage: resolvedProgress,
    completeMessage: resolvedComplete,
    stoppedMessage: stoppedMessage ?? '',
    errorMessage: errorMessage ?? '',
  };
  const latestRef = useRef(current);
  latestRef.current = current;

  const prevStatusRef = useRef<StreamingPhase | null>(null);
  const lastMilestonePropRef = useRef<string | undefined>(undefined);
  const lastPoliteAtRef = useRef<number | null>(null);
  const pendingMilestoneRef = useRef<string | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearThrottleTimer = useCallback(() => {
    if (throttleTimerRef.current !== null) {
      clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    clearThrottleTimer();
    if (heartbeatTimerRef.current !== null) {
      clearTimeout(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  }, [clearThrottleTimer]);

  const armHeartbeat = useCallback(() => {
    if (heartbeatTimerRef.current !== null) {
      clearTimeout(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    const latest = latestRef.current;
    if (latest.status !== 'streaming' || latest.heartbeatMs === null || !latest.progressMessage.trim()) return;
    heartbeatTimerRef.current = setTimeout(() => {
      heartbeatTimerRef.current = null;
      const nowLatest = latestRef.current;
      if (nowLatest.status !== 'streaming') return;
      const text = nowLatest.progressMessage.trim();
      if (pendingMilestoneRef.current === null && text) {
        announce(text, { politeness: 'polite' });
        lastPoliteAtRef.current = performance.now();
      }
      armHeartbeat();
    }, latest.heartbeatMs);
  }, [announce]);

  const flushPendingMilestone = useCallback(() => {
    throttleTimerRef.current = null;
    const latest = latestRef.current;
    const next = pendingMilestoneRef.current;
    pendingMilestoneRef.current = null;
    if (latest.status !== 'streaming' || !next) return;
    announce(next, { politeness: 'polite' });
    lastPoliteAtRef.current = performance.now();
    armHeartbeat();
  }, [announce, armHeartbeat]);

  const schedulePendingFlush = useCallback(
    (delayMs: number) => {
      if (throttleTimerRef.current !== null) return;
      throttleTimerRef.current = setTimeout(flushPendingMilestone, Math.max(0, Math.min(delayMs, MAX_DELAY)));
    },
    [flushPendingMilestone],
  );

  const announceMilestone = useCallback(
    (message: string) => {
      const text = message.trim();
      const latest = latestRef.current;
      if (latest.status !== 'streaming' || !text) return;
      const now = performance.now();
      const elapsed = lastPoliteAtRef.current === null ? Infinity : now - lastPoliteAtRef.current;
      if (elapsed >= latest.throttleMs) {
        clearThrottleTimer();
        pendingMilestoneRef.current = null;
        announce(text, { politeness: 'polite' });
        lastPoliteAtRef.current = now;
        armHeartbeat();
        return;
      }
      pendingMilestoneRef.current = text;
      schedulePendingFlush(Math.max(0, latest.throttleMs - elapsed));
    },
    [announce, armHeartbeat, clearThrottleTimer, schedulePendingFlush],
  );

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    const latest = latestRef.current;

    if (status === 'streaming') {
      if (prev !== 'streaming') {
        clearTimers();
        pendingMilestoneRef.current = null;
        lastMilestonePropRef.current = undefined;
        lastPoliteAtRef.current = null;
        const startText = latest.startedMessage.trim();
        if (startText) {
          announce(startText, { politeness: 'polite' });
          lastPoliteAtRef.current = performance.now();
        }
      }
      if (pendingMilestoneRef.current !== null && throttleTimerRef.current === null) {
        const elapsed = lastPoliteAtRef.current === null ? Infinity : performance.now() - lastPoliteAtRef.current;
        if (elapsed >= latest.throttleMs) {
          flushPendingMilestone();
        } else {
          schedulePendingFlush(Math.max(0, latest.throttleMs - elapsed));
        }
      }
      armHeartbeat();
      return;
    }

    clearTimers();
    pendingMilestoneRef.current = null;
    lastPoliteAtRef.current = null;
    lastMilestonePropRef.current = undefined;

    if (prev === 'streaming' && status === 'complete') {
      const text = latest.completeMessage.trim();
      if (text) announce(text, { politeness: 'polite' });
    } else if (prev === 'streaming' && status === 'stopped') {
      const text = latest.stoppedMessage.trim();
      if (text) announce(text, { politeness: 'polite' });
    } else if (prev !== null && prev !== 'error' && status === 'error') {
      const text = latest.errorMessage.trim();
      if (text) announce(text, { politeness: 'assertive' });
    }
  }, [
    announce,
    armHeartbeat,
    clearTimers,
    effectiveHeartbeatMs,
    flushPendingMilestone,
    resolvedProgress,
    schedulePendingFlush,
    status,
  ]);

  useEffect(() => {
    if (status !== 'streaming' || pendingMilestoneRef.current === null) return;
    const elapsed = lastPoliteAtRef.current === null ? Infinity : performance.now() - lastPoliteAtRef.current;
    clearThrottleTimer();
    if (elapsed >= effectiveThrottleMs) {
      flushPendingMilestone();
    } else {
      schedulePendingFlush(Math.max(0, effectiveThrottleMs - elapsed));
    }
  }, [clearThrottleTimer, effectiveThrottleMs, flushPendingMilestone, schedulePendingFlush, status]);

  useEffect(() => {
    if (status !== 'streaming') return;
    const trimmed = milestone?.trim();
    if (!trimmed) {
      lastMilestonePropRef.current = undefined;
      return;
    }
    if (trimmed === lastMilestonePropRef.current) return;
    lastMilestonePropRef.current = trimmed;
    announceMilestone(trimmed);
  }, [announceMilestone, milestone, status]);

  useEffect(() => clearTimers, [clearTimers]);

  const busy = status === 'streaming';
  const getRegionProps = useCallback<() => UseStreamingStatusRegionProps>(
    () => (busy ? { 'aria-busy': true } : {}),
    [busy],
  );

  return { announceMilestone, getRegionProps };
}
