import { useLayoutEffect, useRef, type RefObject } from 'react';

type FocusableElement = HTMLElement | SVGElement;

function isFocusableElement(el: Element | null): el is FocusableElement {
  return el instanceof HTMLElement || el instanceof SVGElement;
}

export function useFocusRestore(
  active: boolean,
  {
    restoreTo,
    fallbackTo,
    containerRef,
    nativeReturn = false,
  }: {
    restoreTo?: RefObject<HTMLElement | null>;
    fallbackTo?: RefObject<HTMLElement | null>;
    containerRef?: RefObject<HTMLElement | null>;
    /**
     * The overlay closes a modal <dialog>, which returns focus to the opener by
     * itself. That return still gives way to restoreTo; focus the person put
     * on the opener in any other overlay is kept.
     */
    nativeReturn?: boolean;
  } = {},
): void {
  const prior = useRef<FocusableElement | null>(null);
  const pendingClose = useRef(false);
  const generation = useRef(0);
  const latest = useRef({ restoreTo, fallbackTo, containerRef, nativeReturn });
  latest.current = { restoreTo, fallbackTo, containerRef, nativeReturn };

  useLayoutEffect(() => {
    if (!active) return;
    generation.current += 1;
    if (!pendingClose.current) {
      const current = document.activeElement;
      prior.current = isFocusableElement(current) ? current : null;
    }
    pendingClose.current = false;
    return () => {
      const token = ++generation.current;
      pendingClose.current = true;
      const { restoreTo: to, fallbackTo: backup, containerRef: container, nativeReturn: native } = latest.current;
      const box = container?.current ?? null;
      const saved = prior.current;
      const explicitNow = to?.current ?? null;
      const backupNow = backup?.current ?? null;
      queueMicrotask(() => {
        if (generation.current !== token) return;
        pendingClose.current = false;
        prior.current = null;
        const explicit = explicitNow?.isConnected ? explicitNow : to?.current?.isConnected ? to.current : null;
        const opener = saved && saved !== document.body && saved.isConnected ? saved : null;
        const fallbackEl = backupNow?.isConnected ? backupNow : backup?.current?.isConnected ? backup.current : null;
        const fallback = explicit ?? opener ?? fallbackEl;
        if (!fallback) return;
        const moved = document.activeElement;
        if (
          isFocusableElement(moved) &&
          moved !== document.body &&
          moved !== fallback &&
          !(native && moved === saved) &&
          (!box || !box.contains(moved))
        ) {
          return;
        }
        fallback.focus();
      });
    };
  }, [active]);
}
