'use client';

import { OptionList, Stack, Text } from '@tounsoo/todae';
import { useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import styles from './Virtualization.module.css';
import { computeWindow, scrollTopForIndex } from './windowing';

type OptionItem = {
  id: string;
  label: string;
  region: string;
};

const REGIONS = ['us-east-1', 'us-west-2', 'eu-central-1', 'ap-northeast-2'];
const OPTIONS: readonly OptionItem[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `service-${String(i + 1).padStart(4, '0')}`,
  label: `Service ${String(i + 1).padStart(4, '0')}`,
  region: REGIONS[i % REGIONS.length]!,
}));

const ITEM_HEIGHT = 60;
const VIEWPORT_HEIGHT = 256;
const PAGE_STEP = Math.max(1, Math.floor(VIEWPORT_HEIGHT / ITEM_HEIGHT));

export default function VirtualizedOptionList() {
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [selected, setSelected] = useState<string | null>(OPTIONS[0]!.id);
  const [activeIndex, setActiveIndex] = useState(0);

  const range = computeWindow({
    totalCount: OPTIONS.length,
    itemHeight: ITEM_HEIGHT,
    scrollTop,
    viewportHeight: VIEWPORT_HEIGHT,
  });

  const visible = OPTIONS.slice(range.start, range.end);
  const controlledActive = OPTIONS[activeIndex] ?? OPTIONS[0]!;
  const effectiveActiveIndex =
    activeIndex >= range.start && activeIndex < range.end ? activeIndex : range.start;
  const activeOption = OPTIONS[effectiveActiveIndex] ?? OPTIONS[0]!;

  const moveTo = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(OPTIONS.length - 1, nextIndex));
    const el = listRef.current;
    const height = el?.clientHeight || VIEWPORT_HEIGHT;
    const nextTop = scrollTopForIndex({
      index: clamped,
      itemHeight: ITEM_HEIGHT,
      scrollTop: el?.scrollTop ?? scrollTop,
      viewportHeight: height,
    });
    if (el && el.scrollTop !== nextTop) el.scrollTop = nextTop;
    setScrollTop(nextTop);
    setActiveIndex(clamped);
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    setScrollTop(event.currentTarget.scrollTop);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveTo(effectiveActiveIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveTo(effectiveActiveIndex - 1);
    } else if (event.key === 'PageDown') {
      event.preventDefault();
      moveTo(effectiveActiveIndex + PAGE_STEP);
    } else if (event.key === 'PageUp') {
      event.preventDefault();
      moveTo(effectiveActiveIndex - PAGE_STEP);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveTo(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      moveTo(OPTIONS.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      moveTo(effectiveActiveIndex);
      setSelected(activeOption.id);
    }
  };

  return (
    <Stack.Root gap="condensed">
      <Text.Root variant="label" tone="muted">
        {`${visible.length} of ${OPTIONS.length} options mounted · Selected: ${selected ?? 'None'}`}
      </Text.Root>
      <OptionList.Root
        ref={listRef}
        aria-label="Services"
        value={selected}
        onValueChange={(next) => {
          setSelected(next);
          const idx = OPTIONS.findIndex((item) => item.id === next);
          if (idx >= 0) setActiveIndex(idx);
        }}
        activeValue={controlledActive.id}
        onActiveValueChange={(next) => {
          if (!next) return;
          const idx = OPTIONS.findIndex((item) => item.id === next);
          if (idx >= 0) setActiveIndex(idx);
        }}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        className={styles.optionViewport}
      >
        <div
          className={styles.optionSlice}
          style={{ paddingBlockStart: range.topOffset, paddingBlockEnd: range.bottomOffset }}
        >
          {visible.map((item, offset) => {
            const index = range.start + offset;
            return (
              <OptionList.Option
                key={item.id}
                value={item.id}
                aria-setsize={OPTIONS.length}
                aria-posinset={index + 1}
                className={styles.optionRow}
              >
                {item.label}
                <OptionList.OptionDetail>{item.region}</OptionList.OptionDetail>
              </OptionList.Option>
            );
          })}
        </div>
      </OptionList.Root>
    </Stack.Root>
  );
}
