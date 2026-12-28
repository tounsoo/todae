import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { eventInside } from '../overlay/eventInside.js';
import { alongside, composeHandlers } from '../internal/props.js';

function hovers(event: ReactPointerEvent): boolean {
  return event.pointerType === 'mouse' || (event.pointerType !== 'touch' && event.buttons === 0);
}

function isTap(event: ReactMouseEvent, tapPressed: boolean, hoverIds: ReadonlySet<number>): boolean {
  const { pointerType, pointerId } = event.nativeEvent as Partial<PointerEvent>;
  if (event.detail === 0 || pointerType === '') return false;
  if ((pointerType === 'touch' || pointerType === 'pen') && typeof pointerId === 'number') return !hoverIds.has(pointerId);
  return tapPressed;
}

type Handler<E> = ((event: E) => void) | undefined;

export type RegionPointerHandlers = {
  onPointerEnter?: Handler<ReactPointerEvent<HTMLElement>>;
  onPointerMove?: Handler<ReactPointerEvent<HTMLElement>>;
  onPointerLeave?: Handler<ReactPointerEvent<HTMLElement>>;
  onPointerDown?: Handler<ReactPointerEvent<HTMLElement>>;
  onClickCapture?: Handler<ReactMouseEvent<HTMLElement>>;
  onKeyDown?: Handler<ReactKeyboardEvent<HTMLElement>>;
};

export function useRegionPointer(
  sectionRef: RefObject<HTMLElement | null>,
  { hasOpen, listKey }: { hasOpen: boolean; listKey: string },
  theirs: RegionPointerHandlers,
) {
  const [hovered, setHovered] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [pressed, setPressed] = useState(false);
  const hoverIds = useRef(new Set<number>());
  const pressIds = useRef(new Set<number>());
  // Whether the last press on the region was a tap's, for a click that
  // doesn't say which pointer made it.
  const tapFrom = useRef(false);
  // Timestamp until which a trailing click from an armed swipe must not tap-expand.
  const quietTapUntil = useRef(0);

  const syncHovered = useCallback(() => {
    const section = sectionRef.current;
    if (!section) return;
    let frame = 0;
    // Hover follows the pointer only after the engine's next synthesized move, which Firefox runs after
    // this frame's callbacks, so a hover still shown is read once more a frame later.
    const check = (again: boolean) => {
      frame = requestAnimationFrame(() => {
        try {
          if (section.matches(':hover')) {
            if (again) check(false);
            return;
          }
          hoverIds.current.clear();
          setHovered(false);
        } catch {
          // An engine without :hover keeps what the pointer events said.
        }
      });
    };
    check(true);
    return () => cancelAnimationFrame(frame);
  }, [sectionRef]);

  // A toast removed from under a resting pointer sends no pointerleave.
  useLayoutEffect(() => syncHovered(), [listKey, syncHovered]);

  // Nothing left to use, so the next toast starts collapsed and timed.
  if (tapped && !hasOpen) setTapped(false);

  // A press outside ends a tap's spread, and is the last press now.
  useEffect(() => {
    const section = sectionRef.current;
    if (!hasOpen || !section) return;
    const doc = section.ownerDocument;
    const onPointerDown = (event: PointerEvent) => {
      if (eventInside(section, event)) return;
      tapFrom.current = false;
      setTapped(false);
    };
    doc.addEventListener('pointerdown', onPointerDown, true);
    return () => doc.removeEventListener('pointerdown', onPointerDown, true);
  }, [hasOpen, sectionRef]);

  // On the document, as the region misses the release when the toast under
  // the finger is removed. Before the release can come.
  useLayoutEffect(() => {
    const doc = sectionRef.current?.ownerDocument;
    if (!pressed || !doc) return;
    const onEnd = (event: PointerEvent) => {
      pressIds.current.delete(event.pointerId);
      // A press that turns into a scroll sends no click.
      if (event.type === 'pointercancel') tapFrom.current = false;
      if (pressIds.current.size === 0) setPressed(false);
    };
    doc.addEventListener('pointerup', onEnd, true);
    doc.addEventListener('pointercancel', onEnd, true);
    return () => {
      doc.removeEventListener('pointerup', onEnd, true);
      doc.removeEventListener('pointercancel', onEnd, true);
    };
  }, [pressed, sectionRef]);

  const handlers = {
    // A pointer that can't hover, such as a finger, enters on press and
    // leaves on release, which is no hover.
    onPointerEnter: alongside(theirs.onPointerEnter, (event: ReactPointerEvent<HTMLElement>) => {
      if (!hovers(event)) return;
      hoverIds.current.add(event.pointerId);
      setHovered(true);
    }),
    // A pen lifted off the screen over the region hovers from then on.
    onPointerMove: alongside(theirs.onPointerMove, (event: ReactPointerEvent<HTMLElement>) => {
      if (!hovers(event) || hoverIds.current.has(event.pointerId)) return;
      hoverIds.current.add(event.pointerId);
      setHovered(true);
    }),
    onPointerLeave: alongside(theirs.onPointerLeave, (event: ReactPointerEvent<HTMLElement>) => {
      hoverIds.current.delete(event.pointerId);
      setHovered(hoverIds.current.size > 0);
    }),
    onPointerDown: alongside(theirs.onPointerDown, (event: ReactPointerEvent<HTMLElement>) => {
      quietTapUntil.current = 0;
      const tap = event.pointerType !== 'mouse' && !hoverIds.current.has(event.pointerId);
      tapFrom.current = tap;
      if (!tap) return;
      pressIds.current.add(event.pointerId);
      setPressed(true);
    }),
    onClickCapture: alongside(theirs.onClickCapture, (event: ReactMouseEvent<HTMLElement>) => {
      const tapPressed = tapFrom.current;
      tapFrom.current = false;
      if (performance.now() < quietTapUntil.current) {
        quietTapUntil.current = 0;
        return;
      }
      if (isTap(event, tapPressed, hoverIds.current)) setTapped(true);
    }),
    // A key press is the last press now, so a later click isn't a tap's.
    onKeyDown: composeHandlers(theirs.onKeyDown, () => {
      tapFrom.current = false;
    }),
  };

  const cancelTap = useCallback(() => {
    tapFrom.current = false;
    quietTapUntil.current = performance.now() + 400;
  }, []);

  return { spread: hovered || tapped, pressed, syncHovered, cancelTap, handlers };
}
