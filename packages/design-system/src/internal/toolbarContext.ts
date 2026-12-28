import { createContext, useContext, useLayoutEffect, useState, type RefObject } from 'react';

export type ToolbarOrientation = 'horizontal' | 'vertical';

// `id` is on the toolbar element as data-todae-toolbar, so a control can
// tell its own Toolbar.Root from any other role="toolbar".
type ToolbarContextValue = { orientation: ToolbarOrientation; id: string };

export const ToolbarContext = /* @__PURE__ */ createContext<ToolbarContextValue | null>(null);

// A layer that opens from the toolbar keeps its own keyboard model.
export const TOOLBAR_BOUNDARY = '[role="toolbar"], [popover], dialog';

export function useToolbar(nodeRef: RefObject<HTMLElement | null>): ToolbarContextValue | null {
  const context = useContext(ToolbarContext);
  const [outside, setOutside] = useState(false);
  useLayoutEffect(() => {
    if (!context) return;
    const layer = nodeRef.current?.parentElement?.closest(TOOLBAR_BOUNDARY);
    setOutside(layer?.getAttribute('data-todae-toolbar') !== context.id);
  }, [context, nodeRef]);
  return outside ? null : context;
}
