import { useCallback, useLayoutEffect, useRef, type RefCallback, type RefObject } from 'react';
import { focusWithoutScroll } from '../internal/revealRing.js';
import { getCandidates } from '../overlay/tabbables.js';
import { activeIn, focusLost } from '../internal/activeElement.js';

export type UseFocusHandoffOptions = {
  /** The element that takes focus when the watched element unmounts while it holds focus. */
  to: RefObject<HTMLElement | null>;
};

/**
 * Returns a ref for an element that can unmount while it holds focus, such as
 * buttons that go away once they are used. When it unmounts with focus inside,
 * focus moves to `to` once the commit is done, unless something else took
 * focus by then or `to` is gone too. A click on a control inside, other than a
 * script's click(), focuses that control first, since Safari and Firefox on macOS do not focus a clicked button.
 */
export function useFocusHandoff<T extends HTMLElement = HTMLElement>({ to }: UseFocusHandoffOptions): RefCallback<T> {
  const toRef = useRef(to);
  useLayoutEffect(() => {
    toRef.current = to;
  }, [to]);

  return useCallback((el: T | null) => {
    if (!el) return;
    // In the capture phase, so the control has focus before the product's
    // onClick, which may remove the element at once.
    const focusClicked = (event: MouseEvent) => {
      // Not a script's click() (untrusted, with no click count), which must not
      // pull focus from where the reader is. A keyboard click already has
      // focus; an assistive tech's click, trusted with no count, may not.
      if (!event.isTrusted && event.detail === 0) return;
      // The innermost one: candidates come in document order, wrappers first.
      const control = getCandidates(el)
        .filter((candidate) => candidate.contains(event.target as Node))
        .at(-1);
      if (control && !control.contains(activeIn(control))) focusWithoutScroll(control);
    };
    el.addEventListener('click', focusClicked, true);
    // React runs this cleanup before it takes the element out, so focus is
    // still inside it then; the hand-off itself waits until the commit is done.
    return () => {
      el.removeEventListener('click', focusClicked, true);
      if (!el.contains(activeIn(el))) return;
      const doc = el.ownerDocument;
      queueMicrotask(() => {
        // Still there: a StrictMode check, a new ref, or a hidden Activity tree.
        if (el.isConnected || !focusLost(doc)) return;
        const target = toRef.current.current;
        if (target?.isConnected) target.focus();
      });
    };
  }, []);
}
