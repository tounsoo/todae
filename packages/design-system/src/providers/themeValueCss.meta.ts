import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'themeValueCss',
  description: "themeValueCss(key, value) returns an override value as CSS for that key's type. A spring comes back as the bare linear(…), without the reduced-motion switch themeOverrideStyle writes around it.",
  props: [
    {
      name: 'key',
      type: 'ThemeOverrideKey',
      required: true,
      description: 'A key from THEME_OVERRIDE_KEYS.',
    },
    {
      name: 'value',
      type: 'ThemeOverrideValue',
      required: true,
      description: "A value of the key's type.",
    },
  ],
} as const satisfies ComponentMeta;
