import { useLayoutEffect, useState } from 'react';

export function useStackMeasure(listKey: string): (list: HTMLOListElement | null) => void {
  const [list, setList] = useState<HTMLOListElement | null>(null);
  useLayoutEffect(() => {
    if (!list) return;
    const measure = () => {
      const items = [...list.children] as HTMLElement[];
      let offset = 0;
      items.forEach((item, index) => {
        const height = (item.firstElementChild as HTMLElement | null)?.offsetHeight ?? item.offsetHeight;
        item.style.setProperty('--toast-index', String(index));
        item.style.setProperty('--toast-offset', `${offset}px`);
        if (index === 0) list.style.setProperty('--toast-front-height', `${height}px`);
        offset += height;
      });
      list.style.setProperty('--toast-count', String(items.length));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    for (const item of list.children) {
      observer.observe(item);
      if (item.firstElementChild) observer.observe(item.firstElementChild);
    }
    return () => observer.disconnect();
  }, [list, listKey]);
  return setList;
}
