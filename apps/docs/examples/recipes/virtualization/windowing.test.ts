import { describe, expect, it } from 'vitest';
import { computeWindow, scrollTopForIndex } from './windowing';

describe('virtualization windowing helper', () => {
  it('computes visible range and offsets with overscan', () => {
    expect(
      computeWindow({
        totalCount: 1000,
        itemHeight: 40,
        scrollTop: 0,
        viewportHeight: 200,
        overscan: 2,
      }),
    ).toEqual({
      start: 0,
      end: 7,
      topOffset: 0,
      bottomOffset: 993 * 40,
      totalHeight: 40000,
    });

    expect(
      computeWindow({
        totalCount: 1000,
        itemHeight: 40,
        scrollTop: 20000,
        viewportHeight: 200,
        overscan: 2,
      }),
    ).toEqual({
      start: 498,
      end: 507,
      topOffset: 498 * 40,
      bottomOffset: 493 * 40,
      totalHeight: 40000,
    });
  });

  it('handles empty lists and clamps scroll bounds', () => {
    expect(
      computeWindow({ totalCount: 0, itemHeight: 40, scrollTop: 100, viewportHeight: 200 }),
    ).toEqual({ start: 0, end: 0, topOffset: 0, bottomOffset: 0, totalHeight: 0 });

    const bottom = computeWindow({
      totalCount: 20,
      itemHeight: 40,
      scrollTop: 9999,
      viewportHeight: 200,
      overscan: 2,
    });
    expect(bottom.end).toBe(20);
    expect(bottom.bottomOffset).toBe(0);
  });

  it('scrolls minimally to bring an index into view', () => {
    expect(scrollTopForIndex({ index: 2, itemHeight: 40, scrollTop: 0, viewportHeight: 200 })).toBe(0);
    expect(scrollTopForIndex({ index: 10, itemHeight: 40, scrollTop: 0, viewportHeight: 200 })).toBe(240);
    expect(scrollTopForIndex({ index: 1, itemHeight: 40, scrollTop: 240, viewportHeight: 200 })).toBe(40);
  });
});
