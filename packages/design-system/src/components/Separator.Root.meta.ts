import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'Separator.Root',
  description: 'A native hr drawn from the separator tokens. It keeps the separator role; takes native hr attributes.',
  props: [
    {
      name: 'orientation',
      type: '"horizontal" | "vertical"',
      required: false,
      default: '"horizontal"',
      description: 'Direction the rule runs. Vertical sets aria-orientation="vertical" and stretches across a flex or grid row.',
    },
  ],
} as const satisfies ComponentMeta;
