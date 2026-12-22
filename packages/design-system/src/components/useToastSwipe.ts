import { useEffect, useRef, type RefObject } from 'react';
import { capturePointer } from '../internal/pointerCapture.js';
import { rubberBand } from '../internal/rubberBand.js';
import { reducedMotion } from '../overlay/useOverlayPresence.js';
import type { ToastPlacement } from './Toast.js';

export type ToastSwipeDirection = 'auto' | 'down' | 'up' | 'start' | 'end' | 'none';

export type ResolvedSwipe = { axis: 'x' | 'y'; sign: 1 | -1 } | null;

const SWIPE_ARM_PX = 8;
const OPPOSITE_OVERDRAG_PX = 24;
const EXIT_GLIDE_PX = 48;

/** Resolves `direction` against the region's `placement` and writing direction (`rtl`). */
export function resolveSwipeDirection(
  direction: ToastSwipeDirection,
  placement: ToastPlacement,
  rtl: boolean,
): ResolvedSwipe {
  if (direction === 'none') return null;
  if (direction === 'auto') {
    return { axis: 'y', sign: placement.startsWith('top') ? -1 : 1 };
  }
  if (direction === 'down') return { axis: 'y', sign: 1 };
  if (direction === 'up') return { axis: 'y', sign: -1 };
  if (direction === 'start') return { axis: 'x', sign: rtl ? 1 : -1 };
  return { axis: 'x', sign: rtl ? -1 : 1 };
}

/**
 * Physical pixel offset along the swipe axis: 1:1 in the dismiss direction (`sign`),
 * rubber-band damped in the opposite direction up to `oppositeCap`.
 */
export function swipeOffset(delta: number, sign: 1 | -1, oppositeCap: number): number {
  if (delta * sign >= 0) return delta;
  return -sign * rubberBand(Math.abs(delta), oppositeCap);
}

/** Whether releasing at `offset` and `velocity` (px/ms) commits dismissal. */
export function shouldDismissSwipe(input: {
  offset: number;
  sign: 1 | -1;
  velocity: number;
  size: number;
}): boolean {
  const progress = input.offset * input.sign;
  if (progress <= 0) return false;
  const v = input.velocity * input.sign;
  const distanceThreshold = Math.min(Math.max(input.size * 0.4, 40), 80);
  if (progress >= distanceThreshold) return true;
  if (v >= 0.45 && progress >= 16) return true;
  const projected = progress + v * 150;
  return projected >= Math.min(Math.max(input.size * 0.5, 56), 100);
}

/** Opacity falloff while swiping in the dismiss direction; holds 1 in the opposite direction. */
export function swipeOpacity(offset: number, sign: 1 | -1, size: number): number {
  const progress = offset * sign;
  if (progress <= 0) return 1;
  const fadeSpan = Math.max(size, 120);
  return Math.max(0.15, 1 - (progress / fadeSpan) * 0.85);
}

/**
 * Pointer swipe-to-dismiss for one toast `<li>`. Moves the item via layout
 * custom properties (`--_swipe-x` / `--_swipe-y`) rather than `transform` so
 * tooltips anchored inside the toast stay aligned with their triggers.
 */
export function useToastSwipe({
  itemRef,
  direction,
  placement,
  enabled,
  active,
  onDismiss,
  onSwipeStart,
  onSwipeEnd,
}: {
  itemRef: RefObject<HTMLLIElement | null>;
  direction: ToastSwipeDirection;
  placement: ToastPlacement;
  enabled: boolean;
  /** Whether a new swipe can begin (false while exiting, while keeping click suppression alive). */
  active: boolean;
  onDismiss: () => void;
  onSwipeStart: () => void;
  onSwipeEnd: () => void;
}): void {
  const onDismissRef = useRef(onDismiss);
  const onStartRef = useRef(onSwipeStart);
  const onEndRef = useRef(onSwipeEnd);
  const activeRef = useRef(active);
  onDismissRef.current = onDismiss;
  onStartRef.current = onSwipeStart;
  onEndRef.current = onSwipeEnd;
  activeRef.current = active;

  useEffect(() => {
    const el = itemRef.current;
    if (!el || !enabled || direction === 'none') return;

    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let armed = false;
    let resolved: ResolvedSwipe = null;
    let rtl = false;
    let itemSize = 0;
    let lastOffset = 0;
    let dismissed = false;
    let quietUntil = 0;
    const samples: { t: number; pos: number }[] = [];

    function writeSwipe(offset: number | null, swiping: boolean) {
      if (!el) return;
      el.toggleAttribute('data-swiping', swiping);
      if (offset === null) {
        el.style.removeProperty('--_swipe-x');
        el.style.removeProperty('--_swipe-y');
        el.style.removeProperty('--_swipe-opacity');
        return;
      }
      if (resolved?.axis === 'x') {
        // inset-inline-start flips in RTL; invert physical delta so the toast follows the pointer.
        const logicalX = rtl ? -offset : offset;
        el.style.setProperty('--_swipe-x', `${logicalX}px`);
        el.style.removeProperty('--_swipe-y');
      } else {
        el.style.setProperty('--_swipe-y', `${offset}px`);
        el.style.removeProperty('--_swipe-x');
      }
      if (resolved) {
        el.style.setProperty('--_swipe-opacity', String(swipeOpacity(offset, resolved.sign, itemSize)));
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (!activeRef.current || event.button !== 0 || pointerId != null || dismissed) return;
      quietUntil = 0;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('button, a, input, select, textarea')) return;
      rtl = getComputedStyle(el!).direction === 'rtl';
      resolved = resolveSwipeDirection(direction, placement, rtl);
      if (!resolved) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      const rect = el!.getBoundingClientRect();
      itemSize = resolved.axis === 'x' ? rect.width : rect.height;
      armed = false;
      lastOffset = 0;
      samples.length = 0;
      samples.push({ t: event.timeStamp, pos: resolved.axis === 'x' ? event.clientX : event.clientY });
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId || !resolved) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const primary = resolved.axis === 'x' ? dx : dy;
      const cross = resolved.axis === 'x' ? dy : dx;
      if (!armed) {
        if (Math.abs(primary) < SWIPE_ARM_PX && Math.abs(cross) < SWIPE_ARM_PX) return;
        // Movement along the cross axis belongs to page scrolling or another gesture.
        if (Math.abs(cross) > Math.abs(primary)) {
          pointerId = null;
          resolved = null;
          return;
        }
        armed = true;
        capturePointer(el!, event.pointerId);
        onStartRef.current();
      }
      const oppositeCap = reducedMotion() ? 0 : OPPOSITE_OVERDRAG_PX;
      lastOffset = swipeOffset(primary, resolved.sign, oppositeCap);
      writeSwipe(lastOffset, true);
      samples.push({ t: event.timeStamp, pos: resolved.axis === 'x' ? event.clientX : event.clientY });
      while (samples.length > 1 && event.timeStamp - samples[0]!.t > 100) samples.shift();
    }

    function finish(event: PointerEvent, cancelled: boolean) {
      if (event.pointerId !== pointerId) return;
      const wasArmed = armed;
      const gesture = resolved;
      pointerId = null;
      armed = false;
      if (!wasArmed || !gesture) {
        resolved = null;
        return;
      }
      onEndRef.current();
      if (cancelled) {
        resolved = null;
        writeSwipe(null, false);
        return;
      }
      quietUntil = performance.now() + 400;
      const first = samples[0];
      const last = samples[samples.length - 1];
      const stale = !first || !last || event.timeStamp - last.t > 100;
      const dt = stale ? 1 : Math.max(1, last.t - first.t);
      const velocity = stale ? 0 : (last.pos - first.pos) / dt;
      if (shouldDismissSwipe({ offset: lastOffset, sign: gesture.sign, velocity, size: itemSize })) {
        dismissed = true;
        // Glide past the release point while fading out under data-todae-exiting.
        const exitOffset = lastOffset + gesture.sign * (reducedMotion() ? 0 : EXIT_GLIDE_PX);
        writeSwipe(exitOffset, false);
        el!.style.removeProperty('--_swipe-opacity');
        onDismissRef.current();
      } else {
        resolved = null;
        writeSwipe(null, false);
      }
    }

    function onClick(event: MouseEvent) {
      if (event.detail === 0 || performance.now() >= quietUntil) return;
      quietUntil = 0;
      event.stopPropagation();
      event.preventDefault();
    }

    function onPointerUp(event: PointerEvent) {
      finish(event, false);
    }

    function onPointerCancel(event: PointerEvent) {
      finish(event, true);
    }

    function onTouchMove(event: TouchEvent) {
      if (!armed) return;
      event.preventDefault();
    }

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('click', onClick, { capture: true });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('click', onClick, { capture: true });
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      el.removeEventListener('touchmove', onTouchMove);
      if (armed) onEndRef.current();
      if (dismissed) el.removeAttribute('data-swiping');
      else writeSwipe(null, false);
    };
  }, [direction, enabled, itemRef, placement]);
}
