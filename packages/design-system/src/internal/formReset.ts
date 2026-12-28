import { useLayoutEffect, useRef, type RefObject } from 'react';
import { listenOnRoot } from './rootListeners.js';

export function useFormReset<T>(ref: RefObject<Element | null>, onReset: (atReset: T) => void, read: () => T): void {
  const latest = useRef({ onReset, read });
  useLayoutEffect(() => {
    latest.current = { onReset, read };
  });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Every control on the root shares one listener (rootListeners.ts).
    return listenOnRoot(element.getRootNode(), 'reset', (event) => {
      if (!resetsInputOf(event.target, element)) return;
      const atReset = latest.current.read();
      window.setTimeout(() => {
        if (!event.defaultPrevented) latest.current.onReset(atReset);
      });
    });
  }, [ref]);
}

function resetsInputOf(form: EventTarget | null, element: Element) {
  // Most controls put the ref on the input itself, so it answers without a search.
  if ((element as HTMLInputElement).form === form) return true;
  return ([...element.querySelectorAll('input')] as HTMLInputElement[]).some((input) => input.form === form);
}
