import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useControlledState } from '../hooks/useControlledState.js';
import { useRovingFocus, type UseRovingFocusResult } from '../hooks/useRovingFocus.js';
import { useFocusLeave } from '../overlay/useFocusLeave.js';
import { composeHandlers, cx, useComposedRefs } from '../internal/props.js';
import { domSafe, useDomId } from '../internal/domId.js';
import { cancelLayout, queueLayout, STAGE } from '../internal/layoutBatch.js';
import { watchScroller } from '../internal/sharedObservers.js';
import { ScrollEdges } from './scrollEdges.js';
import styles from './Tabs.module.css';

export type TabsOrientation = 'horizontal' | 'vertical';

/**
 * `automatic` selects a tab as soon as it takes focus. `manual` waits for
 * Enter, Space or a click, for panels that are slow to render.
 */
export type TabsActivation = 'automatic' | 'manual';

type TabsValue =
  | { value: string; onValueChange: (value: string) => void; defaultValue?: never }
  | { defaultValue: string; onValueChange?: (value: string) => void; value?: never };

export type TabsRootProps = TabsValue & {
  orientation?: TabsOrientation;
  activation?: TabsActivation;
  children?: ReactNode;
  className?: string;
} & Omit<ComponentPropsWithRef<'div'>, 'children' | 'defaultValue' | 'onChange'>;

export type TabsListProps = {
  /**
   * Whether a horizontal list shows an arrow at each edge where tabs are cut
   * off, while there is more to scroll that way. Resting a mouse or pen on one
   * scrolls toward it. The arrows are for the pointer only: touch, a wheel and
   * the arrow keys scroll the list as before, and assistive technology never
   * meets them. A vertical list never scrolls, so it shows none.
   */
  arrows?: boolean;
  children?: ReactNode;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
} & Omit<ComponentPropsWithRef<'div'>, 'role' | 'children'>;

export type TabsTabProps = {
  value: string;
  children?: ReactNode;
  disabled?: boolean;
  className?: string;
} & Omit<ComponentPropsWithRef<'button'>, 'value' | 'role' | 'type' | 'disabled' | 'id' | 'tabIndex'>;

export type TabsPanelProps = {
  value: string;
  children?: ReactNode;
  /** Keep the panel's children mounted while it is hidden, for state or forms. */
  keepMounted?: boolean;
  className?: string;
} & Omit<ComponentPropsWithRef<'div'>, 'role' | 'id' | 'hidden' | 'children'>;

type TabsContextValue = {
  baseId: string;
  value: string;
  select: (value: string) => void;
  orientation: TabsOrientation;
  activation: TabsActivation;
  roving: UseRovingFocusResult;
  /** Focus left the list. */
  leave: () => void;
  /** A tab went away or turned disabled; it can no longer hold the tab stop. */
  release: (value: string) => void;
};

const TabsContext = /* @__PURE__ */ createContext<TabsContextValue | null>(null);

// Panels read only the selection, so arrowing through the list, which moves
// the tab stop, does not render them.
type TabsPanelContextValue = { baseId: string; value: string; switched: boolean };

const TabsPanelContext = /* @__PURE__ */ createContext<TabsPanelContextValue | null>(null);

function useTabs(part: string): TabsContextValue {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error(`Tabs.${part} must render inside Tabs.Root`);
  return ctx;
}

const tabId = (baseId: string, value: string) => `${baseId}-tab-${domSafe(value)}`;
const panelId = (baseId: string, value: string) => `${baseId}-panel-${domSafe(value)}`;
// Each tab's own anchor name, which the list's indicator follows when the tab is selected.
const tabAnchor = (baseId: string, value: string) => `--todae-${tabId(baseId, value)}`;

function Root({
  value: valueProp,
  defaultValue,
  onValueChange,
  orientation = 'horizontal',
  activation = 'automatic',
  children,
  className,
  ...props
}: TabsRootProps) {
  const baseId = useDomId();
  const [value, select] = useControlledState(valueProp, defaultValue ?? '', onValueChange);
  // Whether the selection has changed since mount, so only a panel switched
  // to fades in, never the one the page first shows.
  const [initial] = useState(value);
  const [switched, setSwitched] = useState(false);
  if (!switched && value !== initial) setSwitched(true);
  // The tab stop is the selected tab, except while focus moves inside the
  // list: then it is the focused tab. Leaving the list returns it to the
  // selected tab, so focus always enters on the selected tab.
  const [navigating, setNavigating] = useState<string | null>(null);
  const leave = useCallback(() => setNavigating(null), []);
  const release = useCallback(
    (gone: string) => setNavigating((current) => (current === gone ? null : current)),
    [],
  );
  const roving = useRovingFocus({
    orientation,
    activeValue: navigating ?? value,
    onActiveValueChange: setNavigating,
  });
  const ctx = useMemo(
    () => ({ baseId, value, select, orientation, activation, roving, leave, release }),
    [activation, baseId, leave, orientation, release, roving, select, value],
  );
  const panelCtx = useMemo(() => ({ baseId, value, switched }), [baseId, switched, value]);
  return (
    <TabsContext.Provider value={ctx}>
      <TabsPanelContext.Provider value={panelCtx}>
        <div {...props} className={cx(styles.root, className)} data-orientation={orientation}>
          {children}
        </div>
      </TabsPanelContext.Provider>
    </TabsContext.Provider>
  );
}

function List({ arrows = true, children, className, style, ref, onBlur, onFocus, ...props }: TabsListProps) {
  const ctx = useTabs('List');
  const container = ctx.roving.getContainerProps(props);
  const focusLeave = useFocusLeave(ctx.leave);
  const own = useRef<HTMLDivElement>(null);
  const refs = useComposedRefs(own, container.ref, ref);
  const horizontal = ctx.orientation === 'horizontal';
  // A horizontal list scrolls sideways, so a selected tab past its edge, on
  // the first render, chosen by the owner, in a list that was hidden until
  // now, or among tabs that arrive late, is scrolled into view, clear of a
  // shown arrow. Only the list scrolls, never the page around it. It measures
  // in the list's own layout (offsets and scroll positions), so a transform
  // on an ancestor, such as a popover growing in, changes nothing. Focus
  // moving to a tab scrolls it into view the browser's own way.
  useLayoutEffect(() => {
    const list = own.current;
    if (!list || !horizontal) return;
    const id = tabId(ctx.baseId, ctx.value);
    let done = false;
    let kept = 0;
    let frame = 0;
    // Scrolls the selected tab into view, or returns false while there is
    // nothing to reveal yet: not rendered, in a list with no box, or in a list
    // that still fits, which tabs arriving later can push it out of.
    const selected = () => [...list.querySelectorAll<HTMLElement>('[role="tab"]')].find((node) => node.id === id);
    const measure = () => {
      const tab = selected();
      if (!tab || list.clientWidth === 0 || tab.offsetParent !== list) return false;
      if (list.scrollWidth <= list.clientWidth) return false;
      const computed = getComputedStyle(list);
      // The scrollport in the content's own coordinates, where a right-to-left
      // list's scrollLeft runs negative.
      const start = list.scrollLeft + (Number.parseFloat(computed.scrollPaddingLeft) || 0);
      const end = list.scrollLeft + list.clientWidth - (Number.parseFloat(computed.scrollPaddingRight) || 0);
      const left = tab.offsetLeft;
      const right = left + tab.offsetWidth;
      if (left >= start && right <= end) return true;
      // A tab wider than the room shows its inline start.
      if (right - left > end - start) list.scrollLeft += computed.direction === 'rtl' ? right - end : left - start;
      else list.scrollLeft += left < start ? left - start : right - end;
      return true;
    };
    // Once per selection, and again each time the list shows after being
    // hidden, which resets its scroll. After that, tabs that join or leave
    // reveal it again only while the list is where this left it, so once the
    // user scrolls, the list stays where they put it.
    const moved = () => done && list.scrollLeft !== kept;
    // Scrolling away from an end shows that end's arrow, which takes room
    // the first pass couldn't see; settle once more after it shows.
    const settle = () => {
      if (moved()) return;
      measure();
      kept = list.scrollLeft;
    };
    const reveal = () => {
      // With the selected tab gone, as while tabs reload, the next one to
      // arrive is revealed afresh, wherever the list was clamped to.
      if (!selected()) done = false;
      if (moved() || !measure()) return;
      done = true;
      kept = list.scrollLeft;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(settle);
    };
    // Chromium places an anchor-positioned box in a right-to-left scroller
    // that overflows off by the whole scroll range, so there the indicator
    // falls back to each tab's own, which can't slide but sits right.
    const flat = () => list.toggleAttribute('data-flat-indicator', getComputedStyle(list).direction === 'rtl' && list.scrollWidth > list.clientWidth);
    // The list's width when last seen, or null before the first look, and
    // whether tabs have joined or left since.
    let width: number | null = null;
    let arrived = false;
    // Each look runs with every other tab list's on the page that looks in
    // this commit or this observer callback, after the scroll arrows have
    // measured and shown, so the lists share one layout and a selected tab is
    // revealed clear of the arrows. A look writes only what changed.
    const key = {};
    const look = () =>
      queueLayout(key, STAGE.reveal, {
        read: () => {
          flat();
          const was = width;
          const joined = arrived;
          width = list.clientWidth;
          arrived = false;
          if (width === 0) done = false;
          // The first look, a list that was hidden showing, and tabs that
          // arrive after the first render, as from loaded data, which may
          // hold the selected one.
          else if (!was || joined) reveal();
        },
      });
    // The list's size, and its tabs', which can change what overflows, and
    // tabs coming and going. The scroll arrows watch the same, and share
    // the watch.
    const watch = watchScroller(list, {
      resized: look,
      children: () => {
        arrived = true;
        look();
      },
    });
    look();
    return () => {
      cancelAnimationFrame(frame);
      cancelLayout(key);
      watch.stop();
      list.removeAttribute('data-flat-indicator');
    };
  }, [horizontal, ctx.baseId, ctx.value]);
  return (
    <div
      {...container}
      ref={refs}
      role="tablist"
      aria-orientation={ctx.orientation}
      data-orientation={ctx.orientation}
      className={cx(styles.list, className)}
      // The indicator follows the selected tab's anchor. Every tab keeps its
      // own name, so changing the selection is this one write, which a
      // consumer's style can't replace.
      style={{ ...style, '--_selected-anchor': tabAnchor(ctx.baseId, ctx.value) } as CSSProperties}
      onFocus={(event: FocusEvent<HTMLDivElement>) => {
        onFocus?.(event);
        focusLeave.onFocus();
      }}
      // The tab stop must return to the selected tab whatever the consumer's
      // handler does, so this runs even if it prevented the event.
      onBlur={(event: FocusEvent<HTMLDivElement>) => {
        onBlur?.(event);
        focusLeave.onBlur(event);
      }}
    >
      {arrows && horizontal && <ScrollEdges axis="inline" />}
      {children}
    </div>
  );
}

function Tab({ value, children, disabled, className, onClick, onFocus, onBlur, onPointerDown, ...props }: TabsTabProps) {
  const ctx = useTabs('Tab');
  // A press that focuses this tab selects it on focus; the click ending that
  // press must not ask the owner a second time.
  const pressing = useRef(false);
  const selectedOnFocus = useRef(false);
  const selected = ctx.value === value;
  const { release } = ctx;
  // Hand the tab stop back to the selected tab when this one goes away.
  useLayoutEffect(() => {
    if (disabled) release(value);
    return () => release(value);
  }, [disabled, release, value]);
  const item = ctx.roving.getItemProps(value, { disabled }, {
    ...props,
    // Automatic activation selects a tab that focus moved to from another
    // tab, never one focus entered on from outside the tabs, such as from an
    // add button inside the list, and never a fallback tab stop entered on
    // while the selected tab is disabled: selecting takes a key or a press.
    onFocus: composeHandlers(onFocus, (event: FocusEvent<HTMLButtonElement>) => {
      const from = event.relatedTarget;
      const scope = event.currentTarget.getAttribute('data-todae-roving');
      const fromTab = from instanceof Element && from.getAttribute('data-todae-roving') === scope;
      if (ctx.activation === 'automatic' && fromTab) {
        selectedOnFocus.current = pressing.current;
        ctx.select(value);
      }
    }),
  });
  return (
    <button
      {...item}
      type="button"
      role="tab"
      id={tabId(ctx.baseId, value)}
      aria-selected={selected}
      aria-controls={panelId(ctx.baseId, value)}
      disabled={disabled}
      data-selected={selected ? '' : undefined}
      data-orientation={ctx.orientation}
      className={cx(styles.tab, className)}
      onPointerDown={composeHandlers(onPointerDown, () => {
        pressing.current = true;
        selectedOnFocus.current = false;
      })}
      onBlur={composeHandlers(onBlur, () => {
        pressing.current = false;
        selectedOnFocus.current = false;
      })}
      // Enter and Space click a native button, which is how manual activation selects.
      onClick={composeHandlers(onClick, (event: MouseEvent<HTMLButtonElement>) => {
        // Only a pointer click ends a press; Enter and Space (detail 0) always ask.
        const skip = selectedOnFocus.current && event.detail > 0;
        pressing.current = false;
        selectedOnFocus.current = false;
        if (!skip) ctx.select(value);
      })}
    >
      {children}
      {/* The list's indicator anchors here, not on the button, so an overlay
          trigger's inline anchor-name on the button can't hide it. */}
      <span className={styles.anchor} style={{ anchorName: tabAnchor(ctx.baseId, value) } as CSSProperties} aria-hidden />
    </button>
  );
}

function Panel({ value, children, keepMounted = false, className, ...props }: TabsPanelProps) {
  const ctx = useContext(TabsPanelContext);
  if (!ctx) throw new Error('Tabs.Panel must render inside Tabs.Root');
  const selected = ctx.value === value;
  return (
    <div
      {...props}
      tabIndex={props.tabIndex ?? 0}
      role="tabpanel"
      id={panelId(ctx.baseId, value)}
      aria-labelledby={tabId(ctx.baseId, value)}
      hidden={!selected}
      data-todae-switched={selected && ctx.switched ? '' : undefined}
      className={cx(styles.panel, className)}
    >
      {selected || keepMounted ? children : null}
    </div>
  );
}

export const Tabs = { Root, List, Tab, Panel } as const;
