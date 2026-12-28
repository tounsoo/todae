import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ToolbarContext } from '../internal/toolbarContext.js';

export type SurfaceListeners = Set<() => void>;

const SurfaceClosedContext = /* @__PURE__ */ createContext<SurfaceListeners | undefined>(undefined);

export function useSurfaceClosed(onClosed: () => void): void {
  const listeners = useContext(SurfaceClosedContext);
  const latest = useRef(onClosed);
  useLayoutEffect(() => {
    latest.current = onClosed;
  });
  useLayoutEffect(() => {
    if (!listeners) return;
    const listener = () => latest.current();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [listeners]);
}

export function useSurfaceClosedSignal(): [listeners: SurfaceListeners, closed: () => void] {
  const [listeners] = useState<SurfaceListeners>(() => new Set());
  const closed = useCallback(() => {
    for (const listener of [...listeners]) listener();
  }, [listeners]);
  return [listeners, closed];
}

export function SurfaceChildren({ listeners, children }: { listeners: SurfaceListeners; children: ReactNode }) {
  return (
    <SurfaceClosedContext.Provider value={listeners}>
      <ToolbarContext.Provider value={null}>{children}</ToolbarContext.Provider>
    </SurfaceClosedContext.Provider>
  );
}
