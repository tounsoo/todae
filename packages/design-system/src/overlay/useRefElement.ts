import { useLayoutEffect, useState, type RefObject } from 'react';

export function useRefElement<T extends Element>(ref: RefObject<T | null>): T | null {
  const [node, setNode] = useState<T | null>(null);
  // Every commit on purpose: a ref has no change signal, and the element can
  // attach later or be replaced. The updater bails out when it is the same.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a ref has no change signal, and the same element bails out
  useLayoutEffect(() => {
    const current = ref.current;
    setNode((prev) => (prev === current ? prev : current));
  });
  return node;
}
