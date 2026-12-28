// The pure rules of Splitter: sizes, collapse and keys. No React, no DOM.

export type SplitterOrientation = 'horizontal' | 'vertical';
export type SplitterPrimary = 'start' | 'end';

/** What a key does to the primary panel's size. */
export type SplitterKeyAction = 'grow' | 'shrink' | 'min' | 'max' | 'toggle';

/** The sizes the primary panel may take, in pixels. `max` is already limited by the container, and may be infinite before it is measured. */
export type Bounds = { min: number; max: number; collapsible: boolean };

export const DEFAULT_SIZE = 240;

export function floorSize(bounds: Bounds): number {
  return Math.min(bounds.collapsible ? 0 : bounds.min, bounds.max);
}

export function clampSize(size: number, bounds: Bounds): number {
  if (Number.isNaN(size)) return floorSize(bounds);
  if (bounds.collapsible && size <= 0) return 0;
  return Math.min(Math.max(size, bounds.min), bounds.max);
}

export function snapSize(size: number, bounds: Bounds): number {
  if (bounds.collapsible && size < bounds.min / 2) return 0;
  return clampSize(size, bounds);
}

export function emptySide(size: number, room: number | null, primary: SplitterPrimary): SplitterPrimary | undefined {
  if (size === 0) return primary;
  if (room !== null && room - size < 1) return primary === 'start' ? 'end' : 'start';
  return undefined;
}

export function stepSize(direction: 'grow' | 'shrink', size: number, bounds: Bounds, step: number): number {
  if (direction === 'grow') {
    return clampSize(bounds.collapsible && size < bounds.min ? bounds.min : size + step, bounds);
  }
  const next = size - step;
  return bounds.collapsible && next < bounds.min ? 0 : clampSize(next, bounds);
}

export function toggledSize(size: number, restore: number, min: number, step: number): number {
  if (size > 0) return 0;
  return restore > 0 ? restore : Math.max(min, step);
}

export function growSign(orientation: SplitterOrientation, primary: SplitterPrimary, rtl: boolean): 1 | -1 {
  const flipped = orientation === 'horizontal' && rtl;
  return (primary === 'start') !== flipped ? 1 : -1;
}

export function keyAction(
  key: string,
  orientation: SplitterOrientation,
  primary: SplitterPrimary,
  rtl: boolean,
): SplitterKeyAction | null {
  switch (key) {
    case 'Home':
      return 'min';
    case 'End':
      return 'max';
    case 'Enter':
      return 'toggle';
  }
  const horizontal = orientation === 'horizontal';
  let direction: 1 | -1;
  if (key === (horizontal ? 'ArrowRight' : 'ArrowDown')) direction = 1;
  else if (key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) direction = -1;
  else return null;
  return direction === growSign(orientation, primary, rtl) ? 'grow' : 'shrink';
}

export function dragSize(pointer: number, startPointer: number, startSize: number, sign: 1 | -1, scale = 1): number {
  return startSize + sign * (pointer - startPointer) * scale;
}
