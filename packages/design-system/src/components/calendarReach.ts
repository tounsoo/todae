/// <reference lib="esnext.temporal" preserve="true" />

import { useEffect, useMemo, useRef, useState } from 'react';

type ReachScan = {
  anchor: Temporal.PlainDate;
  isDateDisabled: (date: Temporal.PlainDate) => boolean;
  min: Temporal.PlainDate | undefined;
  max: Temporal.PlainDate | undefined;
  below: Temporal.PlainDate;
  above: Temporal.PlainDate;
  first: Temporal.PlainDate | null;
  last: Temporal.PlainDate | null;
};

type ReachCache = { current: ReachScan | null };

type ReachLimits = {
  min: Temporal.PlainDate | undefined;
  max: Temporal.PlainDate | undefined;
  isDateDisabled: ((date: Temporal.PlainDate) => boolean) | undefined;
};

type Reach = { first: Temporal.PlainDate | null; last: Temporal.PlainDate | null; done: boolean };

const compare = (a: Temporal.PlainDate, b: Temporal.PlainDate) => Temporal.PlainDate.compare(a, b);

const sameDate = (a: Temporal.PlainDate | undefined, b: Temporal.PlainDate | undefined) =>
  a === b || (a !== undefined && b !== undefined && a.equals(b));

function reachFrom(
  cache: ReachCache,
  anchor: Temporal.PlainDate,
  month: Temporal.PlainYearMonth,
  { min, max, isDateDisabled }: ReachLimits,
  budget: number,
): Reach {
  if (!isDateDisabled) return { first: min ?? null, last: max ?? null, done: true };
  let s = cache.current;
  if (
    !s ||
    !s.anchor.equals(anchor) ||
    s.isDateDisabled !== isDateDisabled ||
    !sameDate(s.min, min) ||
    !sameDate(s.max, max)
  ) {
    s = cache.current = { anchor, isDateDisabled, min, max, below: anchor, above: anchor, first: null, last: null };
  }
  const monthStart = month.toPlainDate({ day: 1 });
  const monthEnd = month.toPlainDate({ day: month.daysInMonth });
  const from = min && compare(min, monthStart) > 0 ? min : monthStart;
  const to = max && compare(max, monthEnd) < 0 ? max : monthEnd;
  let left = budget;
  while (!s.first && compare(s.below, from) > 0 && left-- > 0) {
    s.below = s.below.subtract({ days: 1 });
    if (isDateDisabled(s.below)) s.first = s.below.add({ days: 1 });
  }
  while (!s.last && compare(s.above, to) < 0 && left-- > 0) {
    s.above = s.above.add({ days: 1 });
    if (isDateDisabled(s.above)) s.last = s.above.subtract({ days: 1 });
  }
  const belowDone = Boolean(s.first) || compare(s.below, from) <= 0;
  const aboveDone = Boolean(s.last) || compare(s.above, to) >= 0;
  return {
    first: s.first ?? (belowDone ? (min ?? null) : s.below),
    last: s.last ?? (aboveDone ? (max ?? null) : s.above),
    done: belowDone && aboveDone,
  };
}

const SCAN_DAYS = 732;
const SCAN_CHUNK_DAYS = 32;
const SCAN_SLICE_MS = 8;
const RESTARTS_TOLD = 3;

export function useReach(
  anchor: Temporal.PlainDate | null,
  month: Temporal.PlainYearMonth | null,
  { min, max, isDateDisabled }: ReachLimits,
): Reach | null {
  const cache = useRef<ReachScan | null>(null);
  const monthText = month?.toString() ?? null;
  const fresh = useMemo(
    () =>
      anchor && monthText !== null
        ? reachFrom(cache, anchor, Temporal.PlainYearMonth.from(monthText), { min, max, isDateDisabled }, SCAN_DAYS)
        : null,
    [anchor, isDateDisabled, max, min, monthText],
  );
  // What the frames found, for the render that `fresh` came from.
  const [carried, setCarried] = useState<{ from: Reach | null; reach: Reach } | null>(null);
  useEffect(() => {
    if (!anchor || monthText === null || !fresh || fresh.done) return;
    const target = Temporal.PlainYearMonth.from(monthText);
    let frame = requestAnimationFrame(function step() {
      const until = performance.now() + SCAN_SLICE_MS;
      let next: Reach;
      do next = reachFrom(cache, anchor, target, { min, max, isDateDisabled }, SCAN_CHUNK_DAYS);
      while (!next.done && performance.now() < until);
      if (next.done) setCarried({ from: fresh, reach: next });
      else frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor, fresh, isDateDisabled, max, min, monthText]);
  const reach = carried && carried.from === fresh ? carried.reach : fresh;
  // A new isDateDisabled on every render starts an unfinished scan over each time, so a far
  // day may never become reachable. In development, say so after a few such renders in a row.
  const restarts = useRef<{ last: ReachLimits['isDateDisabled']; done: boolean; count: number; told: boolean }>({
    last: undefined,
    done: true,
    count: 0,
    told: false,
  });
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    const seen = restarts.current;
    // Only a scan cut short by the new function counts, not one the frames had finished.
    const restarted = Boolean(fresh && !fresh.done && !seen.done && seen.last && seen.last !== isDateDisabled);
    seen.count = restarted ? seen.count + 1 : 0;
    seen.last = isDateDisabled;
    seen.done = reach?.done ?? true;
    if (seen.count < RESTARTS_TOLD || seen.told) return;
    seen.told = true;
    console.error(
      'Calendar.Root got a new isDateDisabled on each render, so a range scan starts over and far days may stay out of reach; keep it the same function, such as with useCallback',
    );
  }, [fresh, isDateDisabled, reach]);
  return reach;
}
