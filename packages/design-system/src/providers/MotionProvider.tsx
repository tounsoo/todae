'use client';

import { createContext, useContext, type ComponentProps } from 'react';

/**
 * Motion presets, one per `motion` context in the token resolver. A company
 * that adds a context declares it here too:
 * `declare module '@tounsoo/todae' { interface Motions { brisk: true } }`.
 */
export interface Motions {
  standard: true;
  snappy: true;
  expressive: true;
  calm: true;
}

export type Motion = keyof Motions;

export type MotionProviderProps = {
  /** Defaults to the enclosing MotionProvider's motion, or `standard` with none. */
  motion?: Motion;
} & ComponentProps<'div'>;

// null with no provider above, so the outermost one defaults to standard.
const MotionContext = /* @__PURE__ */ createContext<Motion | null>(null);

export function MotionProvider({ motion: ownMotion, ...props }: MotionProviderProps) {
  const enclosing = useContext(MotionContext);
  const motion = ownMotion ?? enclosing ?? 'standard';
  return (
    <MotionContext.Provider value={motion}>
      <div {...props} data-motion={motion} />
    </MotionContext.Provider>
  );
}

export function useMotion(): Motion {
  return useContext(MotionContext) ?? 'standard';
}
