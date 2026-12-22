import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type PointerEvent,
  type Ref,
  type RefObject,
} from 'react';
import {
  createIntent,
  step,
  type TooltipCommand,
  type TooltipEvent,
  type TooltipOpenReason,
  type TooltipPolicy,
} from './tooltipIntent.js';
import { transformsSettling } from './transformsSettling.js';
import { hoverShowSkipsDelay, releaseHoverTip, retainHoverTip } from './tooltipWarmth.js';
import type { TooltipWire } from './tooltipWire.js';
import { firstTabbable } from './tabbables.js';
import { useEscapeKey } from './useEscapeKey.js';
import { lastInputWasPointer, watchInputModality } from '../internal/inputModality.js';
import { composeHandlers, useComposedRefs, useStableComposedRef } from '../internal/props.js';
import { useDomId } from '../internal/domId.js';
import { anchoredContentStyle, anchorTriggerStyle } from './anchorName.js';
import { tokenMs } from './cssTime.js';
import { aimTooltipOrigin, anchorNamed } from './popoverOrigin.js';
import { useControlledState } from '../hooks/useControlledState.js';

export type { TooltipOpenReason, TooltipWire };

export type TooltipTriggerUserProps = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement | null>;
};

export type TooltipTriggerWire = {
  ref: (node: HTMLElement | null) => void;
  style: CSSProperties;
  'aria-describedby'?: string;
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: (event: FocusEvent<HTMLElement>) => void;
};

export type UseTooltipOptions<I extends boolean = false> = {
  interactive?: I;
  showDelay?: number;
  hideDelay?: number;
  skipDelay?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, reason: TooltipOpenReason) => void;
  enabled?: boolean;
  id?: string;
};

/**
 * Options for Todae's own parts, not exported from the package. `anchorName`
 * is the CSS anchor name the trigger and tip share, for a trigger that sets it
 * itself. `holdsFocus` also holds the tip while an element it accepts has
 * focus, such as an element around the trigger.
 */
export type TooltipInternalOptions = {
  anchorName?: string;
  holdsFocus?: (focused: Element) => boolean;
  /**
   * For a tip that turns on as focus reaches an element around it: called as
   * the `holdsFocus` watch starts, and an element it returns that
   * `holdsFocus` accepts holds the tip as a focusin on it would.
   */
  focusedAtStart?: () => Element | null;
  /** Focus waits for the show delay. Tooltips leave this off. */
  delayFocus?: boolean;
};

/**
 * Holds for a trigger that wires its own handlers, or that turns its tip on
 * only once the person reaches it. `holdFocus` holds the tip for focus
 * already on `target`, unless a pointer put it there, as the trigger's own
 * focus handler would, and `releaseFocus` lets it go as the trigger's blur
 * handler would.
 */
export type TooltipInternalResult = {
  holdHover: () => void;
  releaseHover: (relatedTarget: EventTarget | null) => void;
  holdFocus: (target: Element) => void;
  releaseFocus: (relatedTarget: EventTarget | null) => void;
};

export type UseTooltipResult<I extends boolean = false> = {
  open: boolean;
  interactive: I;
  ids: { tooltip: string };
  triggerRef: RefObject<HTMLElement | null>;
  tooltipRef: RefObject<HTMLElement | null>;
  getTriggerProps: <P extends TooltipTriggerUserProps>(props?: P) => P & TooltipTriggerWire;
  getTooltipProps: () => TooltipWire<I>;
};

// For when the delay tokens can't be read, such as without Todae's stylesheet.
const SHOW_DELAY_MS = 300;
const HIDE_DELAY_MS = 100;

/** The delay policy a tooltip or a mention peek reads from the trigger. */
export function readTooltipPolicy(
  node: Element | null,
  options: { showDelay?: number; hideDelay?: number; delayFocus?: boolean } = {},
): TooltipPolicy {
  const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  return {
    fidelity: coarse ? 'coarse' : 'fine',
    showDelayMs: options.showDelay ?? tokenMs(node, '--todae-tooltip-delay-show') ?? SHOW_DELAY_MS,
    hideDelayMs: options.hideDelay ?? tokenMs(node, '--todae-tooltip-delay-hide') ?? HIDE_DELAY_MS,
    delayFocus: options.delayFocus,
  };
}

/** Runs one step's commands. The delay timer lives here so a peek does not keep its own. */
export function applyTooltipCommands(
  commands: readonly TooltipCommand[],
  timerRef: { current: number | null },
  effects: {
    onElapsed: (token: number) => void;
    commit: (open: boolean, reason: TooltipOpenReason) => void;
    restore: () => void;
  },
): void {
  for (const command of commands) {
    switch (command.kind) {
      case 'clear-delay':
        if (timerRef.current != null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        break;
      case 'start-delay':
        if (timerRef.current != null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          effects.onElapsed(command.token);
        }, command.ms);
        break;
      case 'commit':
        effects.commit(command.open, command.reason);
        break;
      case 'restore-trigger-focus':
        effects.restore();
        break;
      default: {
        const _exhaustive: never = command;
        void _exhaustive;
      }
    }
  }
}

/**
 * Whether focus on `el` came from a pointer, not from keys: the last input was
 * a press, or the browser left `:focus-visible` off. Focus a click put there,
 * or that a menu or other overlay closed by a click hands back, opens no tip;
 * the pointer has the hover tip. Focus from keys, or handed back after keys,
 * still opens it. The press is read as well as the ring because browsers
 * differ on the ring for focus a script moves after a press.
 */
export function pointerFocus(el: Element): boolean {
  return lastInputWasPointer() || (el.matches(':focus') && !el.matches(':focus-visible'));
}

/** `ids` with `id` added at the end, unless it already lists it. */
function joinId(ids: string | undefined, id: string): string {
  const list = ids?.split(/\s+/).filter(Boolean) ?? [];
  return list.includes(id) ? list.join(' ') : [...list, id].join(' ');
}

/** The engine behind useTooltip, with the options and holds of {@link TooltipInternalOptions} and {@link TooltipInternalResult}. */
export function useTooltipInternal<I extends boolean = false>(
  options: UseTooltipOptions<I> = {} as UseTooltipOptions<I>,
  internal: TooltipInternalOptions = {},
): UseTooltipResult<I> & TooltipInternalResult {
  const { anchorName: anchorNameOption, holdsFocus, focusedAtStart, delayFocus = false } = internal;
  const {
    interactive = false as I,
    showDelay,
    hideDelay,
    skipDelay,
    open: openProp,
    defaultOpen,
    onOpenChange,
    enabled = true,
    id,
  } = options;
  const [open, setValue] = useControlledState(openProp, defaultOpen ?? false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  // A commit reports to the owner even when `open` doesn't change, and a controlled
  // commit always renders again so the hover bookkeeping below settles, so the
  // tooltip calls onOpenChange itself rather than through useControlledState.
  const [controlledEpoch, setControlledEpoch] = useState(0);
  // Whether the open showing now skipped its hover show delay because another
  // tip was open or had just closed, so it shows at once instead of fading in.
  const [warm, setWarm] = useState(false);
  const uid = useDomId();
  const contentId = id ?? `todae-tooltip-${uid}`;
  const anchorName = anchorNameOption ?? `--todae-tooltip-${uid}`;
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLElement | null>(null);
  const intentRef = useRef(createIntent());
  const timerRef = useRef<number | null>(null);
  const openRef = useRef(open);
  const onOpenChangeRef = useRef(onOpenChange);
  const showDelayRef = useRef(showDelay);
  const hideDelayRef = useRef(hideDelay);
  const skipDelayRef = useRef(skipDelay);
  const delayFocusRef = useRef(delayFocus);
  const requestedHoverOpenRef = useRef(false);
  const warmHoverRef = useRef(false);
  const countedHoverRef = useRef(false);
  const enabledRef = useRef(enabled);
  const holdsFocusRef = useRef(holdsFocus);
  const focusedAtStartRef = useRef(focusedAtStart);
  const dispatchRef = useRef<(event: TooltipEvent, restoreFocus?: boolean) => void>(() => undefined);
  openRef.current = open;
  onOpenChangeRef.current = onOpenChange;
  showDelayRef.current = showDelay;
  hideDelayRef.current = hideDelay;
  skipDelayRef.current = skipDelay;
  delayFocusRef.current = delayFocus;
  enabledRef.current = enabled;
  holdsFocusRef.current = holdsFocus;
  focusedAtStartRef.current = focusedAtStart;

  // Each commit replaces one still waiting for its trigger to settle.
  const commitSeq = useRef(0);
  // A show waiting for its trigger to stop moving.
  const settlingRef = useRef(false);
  useEffect(
    () => () => {
      commitSeq.current++;
    },
    [],
  );

  const applyCommands = useCallback(
    (commands: readonly TooltipCommand[]) => {
      const commitNow = (next: boolean, reason: TooltipOpenReason) => {
        const hover = reason === 'hover' || reason === 'hover-bridge';
        requestedHoverOpenRef.current = next && hover;
        setWarm(next && hover && warmHoverRef.current);
        setValue(next);
        onOpenChangeRef.current?.(next, reason);
        if (openProp !== undefined) setControlledEpoch((epoch) => epoch + 1);
      };
      applyTooltipCommands(commands, timerRef, {
        onElapsed: (token) => dispatchRef.current({ kind: 'delay-elapsed', token }),
        commit: (next, reason) => {
          const seq = ++commitSeq.current;
          // A tip waits while its trigger moves by a transform, as in a
          // popover that is still growing open. It opens then for what still
          // holds it, the hold that asked or else the other, unless a show
          // delay is running.
          const settling = next ? transformsSettling(triggerRef.current) : null;
          settlingRef.current = settling != null;
          if (!settling) {
            commitNow(next, reason);
            return;
          }
          const asked = reason === 'focus' ? 'focus' : 'hover';
          void settling.then(() => {
            const intent = intentRef.current;
            if (commitSeq.current !== seq) return;
            settlingRef.current = false;
            // A show delay started since then opens it when it runs out.
            if (intent.pending !== null) return;
            if (intent[asked] === 'held') commitNow(next, reason);
            else if (intent.focus === 'held') commitNow(next, 'focus');
            else if (intent.hover === 'held') commitNow(next, 'hover');
          });
        },
        restore: () => setRestoreEpoch((epoch) => epoch + 1),
      });
    },
    [openProp, setValue],
  );

  const dispatch = useCallback(
    (event: TooltipEvent, restoreFocus = false) => {
      if (!enabledRef.current && event.kind !== 'delay-elapsed') return;
      const policy = readTooltipPolicy(triggerRef.current, {
        showDelay: showDelayRef.current,
        hideDelay: hideDelayRef.current,
        delayFocus: delayFocusRef.current,
      });
      const warm =
        event.kind === 'acquire' &&
        event.hold === 'hover' &&
        hoverShowSkipsDelay(Date.now(), skipDelayRef.current ?? SHOW_DELAY_MS);
      if (event.kind === 'acquire' && event.hold === 'hover') warmHoverRef.current = warm;
      // An open that waited out its show delay is cold, whatever acquired since.
      if (event.kind === 'delay-elapsed') warmHoverRef.current = false;
      const result = step({
        policy: warm ? { ...policy, skipHoverShowDelay: true } : policy,
        state: intentRef.current,
        open: openRef.current,
        event,
        restoreFocus,
      });
      intentRef.current = result.state;
      applyCommands(result.commands);
    },
    [applyCommands],
  );
  dispatchRef.current = dispatch;

  const pairContains = useCallback((node: EventTarget | null) => {
    if (!(node instanceof Node)) return false;
    const trigger = triggerRef.current;
    const tooltip = tooltipRef.current;
    return Boolean((trigger && trigger.contains(node)) || (tooltip && tooltip.contains(node)));
  }, []);

  // Whether `node` is an element that `holdsFocus` accepts.
  const holderAccepts = useCallback(
    (node: EventTarget | null) => node instanceof Element && holdsFocusRef.current?.(node) === true,
    [],
  );

  useEffect(() => {
    if (enabled) return;
    intentRef.current = createIntent();
    applyCommands([{ kind: 'clear-delay' }]);
    if (openRef.current) {
      setValue(false);
      onOpenChangeRef.current?.(false, 'escape');
    }
  }, [applyCommands, enabled, setValue]);

  const onEscape = useCallback(() => {
    const tooltip = tooltipRef.current;
    const active = document.activeElement;
    const restoreFocus = Boolean(tooltip && active instanceof Node && tooltip.contains(active));
    dispatch({ kind: 'escape' }, restoreFocus);
  }, [dispatch]);

  useEscapeKey(open, enabled, onEscape, tooltipRef, { closeRequests: false });

  // Focus after a press opens no tip, so the page's presses and keys are watched.
  useEffect(() => watchInputModality(), []);

  useLayoutEffect(() => {
    if (restoreEpoch === 0 || open) return;
    const trigger = triggerRef.current;
    if (!trigger) return;
    (firstTabbable(trigger) ?? trigger).focus();
  }, [open, restoreEpoch]);

  useLayoutEffect(() => {
    const count = open && requestedHoverOpenRef.current;
    if (!open) {
      requestedHoverOpenRef.current = false;
      // An open the owner turned down leaves no warmth for one it makes
      // itself. Only warmth this render shows: a warm open already asked for,
      // as StrictMode's second mount sees it, keeps its warmth.
      if (warm) setWarm(false);
    }
    if (count === countedHoverRef.current) return;
    countedHoverRef.current = count;
    if (count) retainHoverTip();
    else releaseHoverTip(Date.now());
  }, [open, controlledEpoch, warm]);

  // Point the cold-open scale origin at the edge facing the trigger once
  // Tooltip.Root's usePopoverSync has shown the popover. Warm tips appear at
  // once without scaling, so clear any stale origin without reading layout.
  useLayoutEffect(() => {
    const tip = tooltipRef.current;
    if (!open || warm) {
      tip?.style.removeProperty('--_origin');
      return;
    }
    const anchor = triggerRef.current ?? (tip ? anchorNamed(tip, anchorName) : null);
    if (tip && anchor) aimTooltipOrigin(tip, anchor);
  }, [anchorName, open, warm]);

  useEffect(() => {
    if (!open || !enabled) return;
    function onFocusIn(event: globalThis.FocusEvent) {
      if (pairContains(event.target) || holderAccepts(event.composedPath()[0] ?? null)) return;
      dispatch({ kind: 'release', hold: 'focus' });
    }
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [dispatch, enabled, holderAccepts, open, pairContains]);

  // Focus on an element that holdsFocus accepts holds the tip as focus on the
  // trigger does. The element itself is the composed path's first entry, so
  // one inside a shadow root counts. Only a focusin acquires, or the focus
  // that `focusedAtStart` reports as having just turned the tip on, so a tip
  // never opens without the person moving focus, and the hold ends when focus
  // leaves that element, even if holdsFocus no longer accepts it by then.
  const hasHolder = holdsFocus !== undefined;
  useEffect(() => {
    if (!enabled || !hasHolder) return;
    const doc = triggerRef.current?.ownerDocument ?? document;
    let held: EventTarget | null = null;
    function onFocusIn(event: globalThis.FocusEvent) {
      const focused = event.composedPath()[0] ?? null;
      if (!holderAccepts(focused)) return;
      held = focused;
      dispatch({ kind: 'acquire', hold: 'focus', reason: 'focus' });
    }
    function onFocusOut(event: globalThis.FocusEvent) {
      if (held === null || event.composedPath()[0] !== held) return;
      if (holderAccepts(event.relatedTarget) || pairContains(event.relatedTarget)) return;
      held = null;
      dispatch({ kind: 'release', hold: 'focus' });
    }
    doc.addEventListener('focusin', onFocusIn);
    doc.addEventListener('focusout', onFocusOut);
    const start = focusedAtStartRef.current?.() ?? null;
    if (start !== null && holderAccepts(start)) {
      held = start;
      dispatch({ kind: 'acquire', hold: 'focus', reason: 'focus' });
    } else if (doc.activeElement !== null && holderAccepts(doc.activeElement)) {
      // A focus hold an earlier run of this effect took, as StrictMode runs
      // it twice, is still released when that focus leaves.
      held = doc.activeElement;
    }
    return () => {
      doc.removeEventListener('focusin', onFocusIn);
      doc.removeEventListener('focusout', onFocusOut);
    };
  }, [dispatch, enabled, hasHolder, holderAccepts, pairContains]);

  // dispatch ignores holds while the tip is not enabled.
  const holdHover = useCallback(() => dispatch({ kind: 'acquire', hold: 'hover', reason: 'hover' }), [dispatch]);
  const releaseHover = useCallback(
    (relatedTarget: EventTarget | null) => {
      if (!pairContains(relatedTarget)) dispatch({ kind: 'release', hold: 'hover' });
    },
    [dispatch, pairContains],
  );
  const holdFocus = useCallback(
    (target: Element) => {
      if (!pointerFocus(target)) dispatch({ kind: 'acquire', hold: 'focus', reason: 'focus' });
    },
    [dispatch],
  );
  const releaseFocus = useCallback(
    (relatedTarget: EventTarget | null) => {
      if (!pairContains(relatedTarget) && !holderAccepts(relatedTarget)) dispatch({ kind: 'release', hold: 'focus' });
    },
    [dispatch, holderAccepts, pairContains],
  );

  useEffect(
    () => () => {
      // Unmounting drops a pending show, a delay or a commit waiting for the
      // trigger to stop moving. A closed tip then keeps no hold waiting on
      // it, so a remount, as StrictMode runs one, can take the hold again.
      const dropsShow = timerRef.current != null || settlingRef.current;
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      settlingRef.current = false;
      if (dropsShow && !openRef.current) intentRef.current = { ...createIntent(), seq: intentRef.current.seq };
      if (!countedHoverRef.current) return;
      countedHoverRef.current = false;
      releaseHoverTip(Date.now());
    },
    [],
  );

  const setTrigger = useComposedRefs(triggerRef);
  const triggerComposed = useStableComposedRef(setTrigger);

  const getTriggerProps = useCallback(
    <P extends TooltipTriggerUserProps>(props?: P): P & TooltipTriggerWire => {
      const user = (props ?? {}) as P;
      return {
        ...user,
        // Stable while the caller's ref is; see usePopover.
        ref: triggerComposed(user.ref),
        style: anchorTriggerStyle('--todae-tooltip-anchor', anchorName, user.style),
        'aria-describedby': open && enabled ? joinId(user['aria-describedby'], contentId) : user['aria-describedby'],
        onPointerEnter: composeHandlers(user.onPointerEnter, holdHover),
        // Releases run even when the consumer's handler prevents the event,
        // so a prevented leave or blur cannot strand the tip open.
        onPointerLeave: (event: PointerEvent<HTMLElement>) => {
          user.onPointerLeave?.(event);
          releaseHover(event.relatedTarget);
        },
        onFocus: composeHandlers(user.onFocus, (event: FocusEvent<HTMLElement>) => {
          if (enabled && !(event.target instanceof Element && pointerFocus(event.target))) dispatch({ kind: 'acquire', hold: 'focus', reason: 'focus' });
        }),
        onBlur: (event: FocusEvent<HTMLElement>) => {
          user.onBlur?.(event);
          if (enabled) releaseFocus(event.relatedTarget);
        },
      };
    },
    [anchorName, contentId, dispatch, enabled, holdHover, open, releaseFocus, releaseHover, triggerComposed],
  );

  const setTooltip = useComposedRefs(tooltipRef);
  const getTooltipProps = useCallback((): TooltipWire<I> => {
    const wire = {
      id: contentId,
      open,
      warm: open && warm,
      interactive,
      ref: setTooltip,
      style: anchoredContentStyle('--todae-tooltip-anchor', anchorName),
    };
    if (!interactive) return wire as TooltipWire<I>;
    return {
      ...wire,
      onPointerEnter: () => {
        if (enabled) dispatch({ kind: 'acquire', hold: 'hover', reason: 'hover-bridge' });
      },
      onPointerLeave: (event: PointerEvent<HTMLElement>) => {
        if (enabled && !pairContains(event.relatedTarget)) {
          dispatch({ kind: 'release', hold: 'hover', reason: 'hover-bridge' });
        }
      },
    } as TooltipWire<I>;
  }, [anchorName, contentId, dispatch, enabled, interactive, open, pairContains, setTooltip, warm]);

  return {
    open,
    interactive,
    ids: { tooltip: contentId },
    triggerRef,
    tooltipRef,
    getTriggerProps,
    getTooltipProps,
    holdHover,
    releaseHover,
    holdFocus,
    releaseFocus,
  };
}
