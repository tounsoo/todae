import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { useControlledState } from '../hooks/useControlledState.js';
import { useRovingFocus, type UseRovingFocusResult } from '../hooks/useRovingFocus.js';
import { domSafe, useDomId } from '../internal/domId.js';
import { cancelLayout, queueLayout, STAGE } from '../internal/layoutBatch.js';
import { observeChildren, observeSize } from '../internal/sharedObservers.js';
import { mergeAnchorNames } from '../overlay/anchorName.js';
import { useFocusLeave } from '../overlay/useFocusLeave.js';
import { Button, type ButtonRootProps } from './Button.js';
import buttonStyles from './Button.module.css';
import { cx } from '../internal/cx.js';
import { useComposedRefs } from '../internal/props.js';
import { useToolbar } from '../internal/toolbarContext.js';
import styles from './ToggleGroup.module.css';

export type ToggleGroupOrientation = 'horizontal' | 'vertical';

type ToggleGroupBase = {
  orientation?: ToggleGroupOrientation;
  /** Disables every item. */
  disabled?: boolean;
  children?: ReactNode;
} & Omit<ComponentPropsWithRef<'div'>, 'role' | 'defaultValue' | 'children' | 'onChange'>;

/** One item pressed at most. Pressing the pressed item again clears it, unless `required`. */
export type ToggleGroupSingleProps = ToggleGroupBase & {
  selectionMode?: 'single';
  /** Pressing the pressed item keeps it pressed and does not call onValueChange. */
  required?: boolean;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
};

/** Any number of items pressed. */
export type ToggleGroupMultipleProps = ToggleGroupBase & {
  selectionMode: 'multiple';
  value?: readonly string[];
  defaultValue?: readonly string[];
  onValueChange?: (value: string[]) => void;
};

export type ToggleGroupRootProps = ToggleGroupSingleProps | ToggleGroupMultipleProps;

/** A toggle Button.Root. Its pressed state comes from the group. */
export type ToggleGroupItemProps = {
  value: string;
} & Omit<ButtonRootProps, 'pressed' | 'defaultPressed' | 'onPressedChange' | 'value'>;

type ToggleGroupContextValue = {
  baseId: string;
  singleHorizontal: boolean;
  pressed: ReadonlySet<string>;
  toggle: (value: string) => void;
  /** A controlled value with no onValueChange, which a press can't change. */
  readOnly: boolean;
  disabled: boolean;
  roving: UseRovingFocusResult | null;
};

const ToggleGroupContext = /* @__PURE__ */ createContext<ToggleGroupContextValue | null>(null);

// Each item's own anchor name in a horizontal single-select group, which the
// sliding active thumb follows when a brand sets togglegroup.motion.duration.
const itemAnchor = (baseId: string, value: string) => `--todae-tg-${baseId}-${domSafe(value)}`;

function Root(props: ToggleGroupRootProps) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const toolbar = useToolbar(nodeRef);
  const baseId = useDomId();
  const {
    selectionMode = 'single',
    value: valueProp,
    defaultValue,
    onValueChange,
    orientation = toolbar?.orientation ?? 'horizontal',
    disabled = false,
    className,
    style,
    ref,
    onKeyDown,
    onFocus,
    onBlur,
    children,
    ...rest
  } = props;
  // Only the single shape has `required`. Multiple mode keeps letting a press clear an item.
  // It stays out of the div: the single shape leaves it in `rest`.
  const required = props.selectionMode === 'multiple' ? false : (props.required ?? false);
  const multiple = selectionMode === 'multiple';
  const singleHorizontal = !multiple && orientation === 'horizontal';
  const [value, setValue] = useControlledState<string | null | readonly string[]>(
    valueProp,
    defaultValue ?? (multiple ? [] : null),
  );
  const list = useMemo<readonly string[]>(
    () => (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []),
    [value],
  );
  const pressed = useMemo(() => new Set(list), [list]);

  const toggle = (item: string) => {
    if (multiple) {
      const next = pressed.has(item) ? list.filter((v) => v !== item) : [...list, item];
      setValue(next);
      (onValueChange as ToggleGroupMultipleProps['onValueChange'])?.(next);
    } else if (!(required && pressed.has(item))) {
      const next = pressed.has(item) ? null : item;
      setValue(next);
      (onValueChange as ((value: string | null) => void) | undefined)?.(next);
    }
  };

  // Inside a toolbar the toolbar owns the arrow keys and Tab. On its own,
  // focus enters on the pressed item in single mode and the first item in
  // multiple mode. While focus moves inside, the tab stop follows it, so Tab
  // and Shift+Tab leave the group; leaving puts it back.
  const [navigating, setNavigating] = useState<string | null>(null);
  const roving = useRovingFocus({
    orientation,
    tabStop: toolbar === null,
    activeValue: navigating ?? (multiple ? null : (list[0] ?? null)),
    onActiveValueChange: setNavigating,
  });
  const focusLeave = useFocusLeave(() => setNavigating(null));
  const container = toolbar ? { ref: undefined, onKeyDown } : roving.getContainerProps({ onKeyDown });
  const refs = useComposedRefs(container.ref, nodeRef, ref);

  // Wrapped rows are marked before paint so their outer corners stay rounded.
  // The marks only set radii. The overlap that keeps a line on the group's
  // edge is CSS, so measuring does not move the items.
  useLayoutEffect(() => {
    const node = nodeRef.current;
    const itemClass = styles.item;
    if (!node || itemClass === undefined) return;
    if (orientation !== 'horizontal') {
      clearRowMarks(node, itemClass);
      return;
    }
    const key = {};
    let plan: RowMark[] = [];
    const read = () => {
      plan = planWrappedRows(node, itemClass);
    };
    const write = () => {
      applyRowMarks(plan);
    };
    // The first measure runs in this layout effect, so the corners are set
    // before paint. A later resize shares the page's read-then-write batch.
    read();
    write();
    const measure = () => queueLayout(key, STAGE.measure, { read, write });
    const stops = new Map<Element, () => void>();
    const follow = () => {
      const live = new Set<Element>(rowItems(node, itemClass));
      for (const [el, stop] of stops) {
        if (live.has(el)) continue;
        stop();
        stops.delete(el);
      }
      for (const item of live) {
        if (stops.has(item)) continue;
        stops.set(item, observeSize(item, measure));
      }
    };
    const stopGroup = observeSize(node, measure);
    follow();
    const stopChildren = observeChildren(node, () => {
      follow();
      measure();
    });
    return () => {
      stopGroup();
      stopChildren();
      for (const stop of stops.values()) stop();
      cancelLayout(key);
    };
  }, [orientation]);

  const pressedAnchor = singleHorizontal && list[0] !== undefined ? itemAnchor(baseId, list[0]) : undefined;
  const rootStyle = pressedAnchor
    ? ({ ...style, '--_pressed-anchor': pressedAnchor } as CSSProperties)
    : style;

  return (
    <ToggleGroupContext.Provider
      value={{
        baseId,
        singleHorizontal,
        pressed,
        toggle,
        readOnly: valueProp !== undefined && !onValueChange,
        disabled,
        roving: toolbar ? null : roving,
      }}
    >
      <div
        {...omitRequired(rest)}
        {...container}
        ref={refs}
        style={rootStyle}
        onFocus={(event: FocusEvent<HTMLDivElement>) => {
          onFocus?.(event);
          focusLeave.onFocus();
        }}
        onBlur={(event: FocusEvent<HTMLDivElement>) => {
          onBlur?.(event);
          focusLeave.onBlur(event);
        }}
        role="group"
        data-orientation={orientation}
        data-selection={selectionMode}
        className={cx(
          orientation === 'horizontal' ? cx(buttonStyles.group, styles.horizontal) : styles.vertical,
          className,
        )}
      >
        {children}
      </div>
    </ToggleGroupContext.Provider>
  );
}

function Item({ value, disabled, onFocus, className, style, ...props }: ToggleGroupItemProps) {
  const ctx = useContext(ToggleGroupContext);
  if (!ctx) throw new Error('ToggleGroup.Item must render inside ToggleGroup.Root');
  const off = disabled || ctx.disabled;
  const roving = ctx.roving ? ctx.roving.getItemProps(value, { disabled: off }, { onFocus }) : { onFocus };
  const itemStyle = ctx.singleHorizontal
    ? ({ ...style, anchorName: mergeAnchorNames(style?.anchorName, itemAnchor(ctx.baseId, value)) } as CSSProperties)
    : style;
  return (
    <Button.Root
      variant="secondary"
      {...props}
      style={itemStyle}
      className={cx(styles.item, className)}
      {...roving}
      disabled={off}
      pressed={ctx.pressed.has(value)}
      // A read-only group asks no one, so its items don't render on a press.
      onPressedChange={ctx.readOnly ? undefined : () => ctx.toggle(value)}
    />
  );
}

export const ToggleGroup = { Root, Item } as const;

function omitRequired<T extends object>(props: T): Omit<T, 'required'> {
  if (!('required' in props)) return props;
  const { required: _required, ...dom } = props as T & { required?: unknown };
  return dom;
}

const ROW_START = 'data-todae-row-start';
const ROW_END = 'data-todae-row-end';

function rowItems(container: HTMLElement, itemClass: string) {
  return [...container.children].filter(
    (node): node is HTMLElement => node instanceof HTMLElement && node.classList.contains(itemClass),
  );
}

function clearRowMarks(container: HTMLElement, itemClass: string) {
  for (const item of rowItems(container, itemClass)) {
    item.removeAttribute(ROW_START);
    item.removeAttribute(ROW_END);
  }
}

type RowMark = { item: HTMLElement; start: boolean; end: boolean };

/** The first and last item of each line, once the group has wrapped. One line stays unmarked. */
function planWrappedRows(container: HTMLElement, itemClass: string): RowMark[] {
  const items = rowItems(container, itemClass);
  const rows: HTMLElement[][] = [];
  for (const item of items) {
    const top = item.getBoundingClientRect().top;
    const row = rows.find((group) => {
      const first = group[0];
      return first !== undefined && Math.abs(first.getBoundingClientRect().top - top) < 1;
    });
    if (row) row.push(item);
    else rows.push([item]);
  }
  const wrapped = rows.length > 1;
  return items.map((item) => {
    const row = rows.find((group) => group.includes(item));
    const index = row ? row.indexOf(item) : 0;
    return {
      item,
      start: wrapped && index === 0,
      end: wrapped && row !== undefined && index === row.length - 1,
    };
  });
}

function applyRowMarks(plan: readonly RowMark[]) {
  for (const mark of plan) {
    mark.item.toggleAttribute(ROW_START, mark.start);
    mark.item.toggleAttribute(ROW_END, mark.end);
  }
}
