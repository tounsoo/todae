import { useEffect, useRef, type RefObject } from 'react';
import { capturePointer } from '../internal/pointerCapture.js';
import { reducedMotion } from './useOverlayPresence.js';
import { useRefElement } from './useRefElement.js';

export type SheetSnap = 'mid' | 'full';

/** Maximum rubber-band overdrag past a snap boundary, in CSS pixels. */
const OVERDRAG_LIMIT_PX = 36;

/**
 * Asymptotic rubber-band damping for pulling `overshoot` pixels past a boundary.
 * Starts at 0.55x pointer travel and approaches `limit` smoothly without a hard stop.
 */
export function rubberBand(overshoot: number, limit: number): number {
  if (overshoot <= 0 || limit <= 0) return 0;
  return (overshoot * limit * 0.55) / (overshoot * 0.55 + limit);
}

export type DragBounds = {
  /** Lowest height the sheet drags to freely (0 when dismissible, else lowest snap height). */
  minHeight?: number;
  /** Maximum rubber-band travel above `maxHeight` (0 disables overdrag). */
  upperOverdrag?: number;
  /** Maximum rubber-band travel below `minHeight` (0 disables overdrag). */
  lowerOverdrag?: number;
};

export function dragOrigin(input: {
  fromHandle: boolean;
  inBody: boolean;
  scrollTop: number;
}): 'handle' | 'body' | null {
  if (input.fromHandle) return 'handle';
  if (input.inBody && input.scrollTop === 0) return 'body';
  return null;
}

export function dragHeight(
  startHeight: number,
  pointerDeltaY: number,
  maxHeight: number,
  bounds: DragBounds = {},
): number {
  const minHeight = bounds.minHeight ?? 0;
  const upperOverdrag = bounds.upperOverdrag ?? 0;
  const lowerOverdrag = bounds.lowerOverdrag ?? 0;
  const raw = startHeight - pointerDeltaY;
  if (raw > maxHeight) return maxHeight + rubberBand(raw - maxHeight, upperOverdrag);
  if (raw < minHeight) return Math.max(0, minHeight - rubberBand(minHeight - raw, lowerOverdrag));
  return raw;
}

export function resolveRelease(input: {
  height: number;
  velocity: number;
  heights: { mid: number; full: number };
  snapPoints: readonly SheetSnap[];
  dismissOnDrag: boolean;
}): 'dismiss' | SheetSnap {
  const projected = input.height - input.velocity * 150;
  if (input.dismissOnDrag) {
    const pulled = input.heights.mid - input.height;
    if (input.velocity > 0 && pulled >= input.heights.mid * 0.3) return 'dismiss';
    if (projected < input.heights.mid * 0.5) return 'dismiss';
  }
  let best: SheetSnap = input.snapPoints[0] ?? 'mid';
  let bestDist = Number.POSITIVE_INFINITY;
  for (const snap of input.snapPoints) {
    const dist = Math.abs(projected - input.heights[snap]);
    if (dist < bestDist) {
      best = snap;
      bestDist = dist;
    }
  }
  return best;
}

function readPx(el: HTMLElement, name: string, vh: number): number {
  const raw = getComputedStyle(el).getPropertyValue(name).trim();
  if (raw.endsWith('rem')) return parseFloat(raw) * 16;
  if (raw.endsWith('px')) return parseFloat(raw);
  if (raw.endsWith('vh') || raw.endsWith('dvh')) return (parseFloat(raw) / 100) * vh;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

function sheetHeights(sheet: HTMLElement): { mid: number; full: number } {
  const vh = window.innerHeight;
  const midRatio = readPx(sheet, '--todae-sheet-snap-mid', vh) || 0.5;
  const inset = readPx(sheet, '--todae-sheet-snap-full-inset', vh);
  return { mid: midRatio * vh, full: Math.max(0, vh - inset) };
}

export function useSnapDrag({
  sheetRef,
  bodyRef,
  snap,
  snapPoints,
  onSnap,
  onDismiss,
  enabled,
  dismissOnDrag,
}: {
  sheetRef: RefObject<HTMLElement | null>;
  bodyRef: RefObject<HTMLElement | null>;
  snap: SheetSnap;
  snapPoints: readonly SheetSnap[];
  onSnap: (snap: SheetSnap) => void;
  onDismiss: () => void;
  enabled: boolean;
  dismissOnDrag: boolean;
}): void {
  const snapRef = useRef(snap);
  const pointsRef = useRef(snapPoints);
  const onSnapRef = useRef(onSnap);
  const onDismissRef = useRef(onDismiss);
  const dismissRef = useRef(dismissOnDrag);
  snapRef.current = snap;
  pointsRef.current = snapPoints;
  onSnapRef.current = onSnap;
  onDismissRef.current = onDismiss;
  dismissRef.current = dismissOnDrag;

  const sheet = useRefElement(sheetRef);

  useEffect(() => {
    if (!sheet || !enabled) return;
    // The sheet is the <dialog>; its ::backdrop inherits the scrim progress.
    const surface = sheet;

    let pointerId: number | null = null;
    let origin: 'handle' | 'body' | null = null;
    let startY = 0;
    let startHeight = 0;
    // The height the last move set, read back at the release.
    let lastHeight = 0;
    let armed = false;
    const samples: { t: number; y: number }[] = [];

    // A drag-dismiss keeps the dragged height so the exit slides off from
    // where the finger let go. Set while that release waits on the owner.
    let dismissing = false;
    let frame = 0;

    function setDrag(height: number | null, dragging: boolean) {
      surface.toggleAttribute('data-dragging', dragging);
      if (height == null) {
        surface.style.removeProperty('--_drag-height');
        surface.style.removeProperty('--_scrim-progress');
        return;
      }
      surface.style.setProperty('--_drag-height', `${height}px`);
      const heights = sheetHeights(surface);
      const progress = !dismissRef.current || height >= heights.mid ? 1 : Math.max(0, height / heights.mid);
      surface.style.setProperty('--_scrim-progress', String(progress));
    }

    function onPointerDown(event: PointerEvent) {
      if (event.button !== 0 || pointerId != null) return;
      quietUntil = 0;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const fromHandle = Boolean(target.closest('[data-todae-sheet-drag-handle]'));
      const interactive = target.closest('button, a, input, select, textarea');
      if (interactive && !fromHandle) return;
      const body = bodyRef.current;
      const inBody = Boolean(body && body.contains(target));
      origin = dragOrigin({ fromHandle, inBody, scrollTop: body?.scrollTop ?? 0 });
      if (!origin) return;
      pointerId = event.pointerId;
      startY = event.clientY;
      const heights = sheetHeights(surface);
      const measured = surface.getBoundingClientRect().height;
      startHeight = measured > 0 ? measured : heights[snapRef.current];
      lastHeight = startHeight;
      armed = false;
      samples.length = 0;
      samples.push({ t: event.timeStamp, y: event.clientY });
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId || origin == null) return;
      const dy = event.clientY - startY;
      if (!armed) {
        if (Math.abs(dy) <= 6) return;
        if (origin === 'body' && dy <= 0) {
          pointerId = null;
          origin = null;
          return;
        }
        armed = true;
        // A new drag owns the variables; the last release's frames must not clear them.
        cancelAnimationFrame(frame);
        dismissing = false;
        // The drag still works without capture.
        capturePointer(surface, event.pointerId);
      }
      const heights = sheetHeights(surface);
      const maxHeight = pointsRef.current.includes('full') ? heights.full : heights.mid;
      const minSnapHeight = pointsRef.current.includes('mid') ? heights.mid : heights.full;
      const reduce = reducedMotion();
      // Stay inside the 100dvh ceiling so max-height never clips the upper stretch.
      const upperOverdrag = reduce ? 0 : Math.min(OVERDRAG_LIMIT_PX, Math.max(0, window.innerHeight - maxHeight));
      const minHeight = dismissRef.current ? 0 : minSnapHeight;
      const lowerOverdrag = reduce || dismissRef.current ? 0 : Math.min(OVERDRAG_LIMIT_PX, minSnapHeight);
      lastHeight = dragHeight(startHeight, dy, maxHeight, { minHeight, upperOverdrag, lowerOverdrag });
      setDrag(lastHeight, true);
      samples.push({ t: event.timeStamp, y: event.clientY });
      while (samples.length > 1 && event.timeStamp - samples[0]!.t > 100) samples.shift();
    }

    function finish(event: PointerEvent, cancelled: boolean) {
      if (event.pointerId !== pointerId) return;
      const wasArmed = armed;
      const lastOrigin = origin;
      pointerId = null;
      origin = null;
      armed = false;
      if (!wasArmed || lastOrigin == null || cancelled) {
        setDrag(null, false);
        return;
      }
      swallowClick();
      const heights = sheetHeights(surface);
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = first && last ? Math.max(1, last.t - first.t) : 1;
      const velocity = first && last ? (last.y - first.y) / dt : 0;
      const next = resolveRelease({
        height: lastHeight,
        velocity,
        heights,
        snapPoints: pointsRef.current,
        dismissOnDrag: dismissRef.current,
      });
      setDrag(lastHeight, false);
      if (next === 'dismiss') {
        dismissing = true;
        onDismissRef.current();
      } else if (next !== snapRef.current) {
        onSnapRef.current(next);
      }
      // The snap height takes over on the next frames and the sheet moves to
      // it. After a dismiss the owner may keep the sheet open, to ask first or
      // because `open` is read-only. Unless it started its exit by then, the
      // sheet goes back to its snap height; it must never stay open at the
      // dragged height, which can be zero.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (surface.hasAttribute('data-todae-exiting')) return;
          dismissing = false;
          setDrag(null, false);
        });
      });
    }

    // A drag's release can also click what it started on: the grabber, which
    // toggles the height, or a close part in the header. The drag already
    // chose, so a pointer's click soon after it is dropped. On touch the click
    // comes in a later task than the release, so the window is time-based, and
    // the next press ends it early.
    let quietUntil = 0;

    function swallowClick() {
      quietUntil = performance.now() + 400;
    }

    function onClick(event: MouseEvent) {
      // A keyboard or scripted click (detail 0) is never the drag's own.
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

    // A fresh open starts at its snap height, whatever an earlier exit left.
    setDrag(null, false);
    surface.addEventListener('pointerdown', onPointerDown);
    surface.addEventListener('click', onClick, { capture: true });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    surface.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      surface.removeEventListener('pointerdown', onPointerDown);
      surface.removeEventListener('click', onClick, { capture: true });
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      surface.removeEventListener('touchmove', onTouchMove);
      cancelAnimationFrame(frame);
      // An accepted drag-dismiss closes the sheet, which ends this effect
      // before the exit starts; the exit still needs the dragged height. The
      // next open clears it.
      if (dismissing) surface.removeAttribute('data-dragging');
      else setDrag(null, false);
    };
  }, [bodyRef, enabled, sheet]);
}
