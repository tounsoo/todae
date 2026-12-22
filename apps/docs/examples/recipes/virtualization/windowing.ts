export type WindowInput = {
  totalCount: number;
  itemHeight: number;
  scrollTop: number;
  viewportHeight: number;
  overscan?: number;
};

export type WindowRange = {
  start: number;
  end: number;
  topOffset: number;
  bottomOffset: number;
  totalHeight: number;
};

export function computeWindow({
  totalCount,
  itemHeight,
  scrollTop,
  viewportHeight,
  overscan = 4,
}: WindowInput): WindowRange {
  if (totalCount <= 0 || itemHeight <= 0) {
    return { start: 0, end: 0, topOffset: 0, bottomOffset: 0, totalHeight: 0 };
  }
  const totalHeight = totalCount * itemHeight;
  const safeViewport = Math.max(viewportHeight, itemHeight);
  const clampedTop = Math.max(0, Math.min(scrollTop, Math.max(0, totalHeight - safeViewport)));
  const firstVisible = Math.floor(clampedTop / itemHeight);
  const visibleCount = Math.ceil(safeViewport / itemHeight);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(totalCount, firstVisible + visibleCount + overscan);
  return {
    start,
    end,
    topOffset: start * itemHeight,
    bottomOffset: Math.max(0, (totalCount - end) * itemHeight),
    totalHeight,
  };
}

export function scrollTopForIndex({
  index,
  itemHeight,
  scrollTop,
  viewportHeight,
}: {
  index: number;
  itemHeight: number;
  scrollTop: number;
  viewportHeight: number;
}): number {
  const safeViewport = Math.max(viewportHeight, itemHeight);
  const itemTop = index * itemHeight;
  const itemBottom = itemTop + itemHeight;
  if (itemTop < scrollTop) return itemTop;
  if (itemBottom > scrollTop + safeViewport) return Math.max(0, itemBottom - safeViewport);
  return scrollTop;
}
