import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { failureOf } from './optionList/load.js';
import type { ComboboxFieldState } from './useCombobox.state.js';

type CreateResult = string | void | Promise<string | void>;

type CreateRequest = { label: string; startValue: string | null; dropped: boolean; controller: AbortController };

const NONE: ReadonlySet<string> = new Set();

export function readsLabel(text: string, label: string): boolean {
  return text.trim().toLowerCase() === label.trim().toLowerCase();
}

const keyOf = (label: string) => label.trim().toLowerCase();

function report(thrown: unknown): void {
  if (typeof globalThis.reportError !== 'function') throw thrown;
  globalThis.reportError(thrown);
}

function holds(request: CreateRequest, text: string, single: string | null, multiple: boolean): boolean {
  return multiple || (readsLabel(text, request.label) && Object.is(single, request.startValue));
}

export function useComboboxCreate(multiple: boolean, inputValue: string, fieldNow: () => ComboboxFieldState) {
  const requests = useRef(new Map<string, CreateRequest>());
  // The labels of the live requests, for rendering.
  const [live, setLive] = useState(NONE);
  const [error, setError] = useState<unknown | null>(null);
  // Any change to the text, the hook's or a controlled owner's, clears the last failure.
  const [errorText, setErrorText] = useState(inputValue);
  if (errorText !== inputValue) {
    setErrorText(inputValue);
    setError(null);
  }

  const sync = useCallback(() => {
    const keys = [...requests.current].filter(([, request]) => !request.dropped).map(([key]) => key);
    setLive(keys.length === 0 ? NONE : new Set(keys));
  }, []);

  const run = useCallback(
    (
      label: string,
      start: (signal: AbortSignal) => CreateResult | undefined,
      commit: (canonical: string | void) => void,
    ) => {
      const key = keyOf(label);
      const now = fieldNow;
      const pending = requests.current.get(key);
      if (pending) {
        if (pending.dropped) {
          pending.dropped = false;
          pending.startValue = now().single;
          sync();
        }
        return;
      }
      setError(null);
      const controller = new AbortController();
      let result: CreateResult | undefined;
      try {
        result = start(controller.signal);
      } catch (reason) {
        setError(failureOf(reason));
        return;
      }
      if (!isThenable(result)) {
        commit(result);
        return;
      }
      const request: CreateRequest = { label, startValue: now().single, dropped: false, controller };
      requests.current.set(key, request);
      sync();
      const settle = () => {
        if (requests.current.get(key) !== request) return false;
        requests.current.delete(key);
        sync();
        return !request.dropped && holds(request, now().inputValue, now().single, multiple);
      };
      void Promise.resolve(result).then(
        (canonical) => {
          // Rendered at once, so a controlled owner's new value is what the next
          // create to settle in this tick builds on.
          try {
            flushSync(() => {
              if (settle()) commit(canonical);
            });
          } catch (thrown) {
            report(thrown);
          }
        },
        (reason: unknown) => {
          // Reported only while the text still asks for this label.
          if (settle() && readsLabel(now().inputValue, label)) setError(failureOf(reason));
        },
      );
    },
    [fieldNow, multiple, sync],
  );

  const cancel = useCallback(() => {
    for (const request of requests.current.values()) request.dropped = true;
    sync();
  }, [sync]);

  const clearError = useCallback(() => setError(null), []);

  // Unmounting, or an Activity hiding the field, aborts every request and forgets
  // it, since the field let go of it: none commits, and running its label again
  // once shown calls `onCreate` again.
  useEffect(
    () => () => {
      for (const request of requests.current.values()) request.controller.abort();
      requests.current.clear();
      sync();
    },
    [sync],
  );

  const isPending = useCallback((label: string) => live.has(keyOf(label)), [live]);

  return { creating: live.size > 0, isPending, error, run, cancel, clearError };
}

function isThenable(result: CreateResult | undefined): result is Promise<string | void> {
  return result != null && typeof result === 'object' && 'then' in result;
}
