import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'useMotion',
  description: "useMotion() returns the nearest MotionProvider's motion preset, or standard outside one.",
  props: [],
} as const satisfies ComponentMeta;
