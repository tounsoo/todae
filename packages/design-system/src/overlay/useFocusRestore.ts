import { useLayoutEffect, useRef, type RefObject } from 'react';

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
  const prior = useRef<HTMLElement | null>(null);
  const latest = useRef({ restoreTo, fallbackTo, containerRef, nativeReturn });
  latest.current = { restoreTo, fallbackTo, containerRef, nativeReturn };

  useLayoutEffect(() => {
    if (!active) return;
    const current = document.activeElement;
    prior.current = current instanceof HTMLElement ? current : null;
    return () => {
      const { restoreTo: to, fallbackTo: backup, containerRef: container, nativeReturn: native } = latest.current;
      const box = container?.current ?? null;
      const saved = prior.current;
      queueMicrotask(() => {
        const explicit = to?.current?.isConnected ? to.current : null;
        const opener = saved && saved !== document.body && saved.isConnected ? saved : null;
        const fallback = explicit ?? opener ?? (backup?.current?.isConnected ? backup.current : null);
        if (!fallback) return;
        const moved = document.activeElement;
        if (
          moved instanceof HTMLElement &&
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
