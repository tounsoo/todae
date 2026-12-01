import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'MotionProvider',
  description:
    'Sets data-motion for a motion preset: standard, snappy, expressive or calm. A preset retimes the motion roles and the curves of things that appear and go; reduced motion still wins.',
  props: [
    {
      name: 'motion',
      type: '"standard" | "snappy" | "expressive" | "calm"',
      required: false,
      default: 'the enclosing MotionProvider\'s, or "standard"',
      description: 'Motion preset written to data-motion.',
    },
    {
      name: 'children',
      type: 'React.ReactNode',
      required: false,
      description: 'Subtree that inherits the preset’s motion tokens.',
    },
  ],
} as const satisfies ComponentMeta;
