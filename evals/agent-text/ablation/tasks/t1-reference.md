# Reference: how an existing server-safe component (Kbd) is built in this repo

## packages/design-system/src/components/Kbd.tsx
```
import type { ComponentPropsWithRef } from 'react';
import { cx } from '../internal/cx.js';
import styles from './Kbd.module.css';

/**
 * A native `kbd`, drawn as a key cap. For a shortcut, put one per key inside an
 * outer one, as HTML defines it: the outer one stays plain text.
 */
export type KbdRootProps = ComponentPropsWithRef<'kbd'>;

function Root({ className, ...props }: KbdRootProps) {
  return <kbd {...props} className={cx(styles.root, className)} />;
}

export const Kbd = { Root } as const;
```

## packages/design-system/src/components/Kbd.Root.meta.ts
```
import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'Kbd.Root',
  description: 'A native kbd drawn as a key cap from the kbd tokens. One with keys or samp inside stays plain text. Takes native kbd attributes.',
  props: [
    {
      name: 'children',
      type: 'React.ReactNode',
      required: false,
      description: 'A key name, or for a shortcut one Kbd.Root per key.',
    },
  ],
} as const satisfies ComponentMeta;
```

## packages/design-system/src/components/Kbd.module.css
```
@layer todae.components.native {
  .root {
    display: inline-block;
    padding: var(--todae-kbd-padding-y) var(--todae-kbd-padding-x);
    border: var(--todae-kbd-border-width) solid var(--todae-kbd-border);
    border-block-end-width: calc(var(--todae-kbd-border-width) * 2);
    border-radius: var(--todae-kbd-radius);
    background: var(--todae-kbd-bg);
    color: var(--todae-kbd-fg);
    font-family: var(--todae-kbd-font-family);
    font-size: calc(1em * var(--todae-kbd-font-scale));
    white-space: nowrap;
  }

  /* A shortcut (keys inside a kbd) or echoed input (samp inside a kbd) stays plain text. */
  .root:has(kbd, samp) {
    display: inline;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    color: inherit;
    font-family: inherit;
    font-size: inherit;
    white-space: inherit;
  }
}
```

## packages/design-system/src/server/kbd.ts
```
// Server-safe entry: no 'use client', so a Server Component can render Kbd directly.
export { Kbd, type KbdRootProps } from '../components/Kbd.js';
```

## Other places Kbd is registered
apps/bench/app/cases/basics.tsx:17:  Kbd,
apps/bench/app/cases/basics.tsx:325:  Kbd: [
apps/bench/app/cases/basics.tsx:327:      id: "kbd",
apps/bench/app/cases/basics.tsx:328:      title: "Kbd shortcut",
apps/bench/app/cases/basics.tsx:330:        <Kbd.Root>
apps/bench/app/cases/basics.tsx:331:          <Kbd.Root>⌘</Kbd.Root>
apps/bench/app/cases/basics.tsx:332:          <Kbd.Root>K</Kbd.Root> {index} {tick}
apps/bench/app/cases/basics.tsx:333:        </Kbd.Root>
apps/docs/components/siteGroups.ts:37:      ['/code', 'Code and Kbd'],
apps/docs/tsconfig.json:48:      "@tounsoo/todae/kbd": ["../../packages/design-system/src/server/kbd.ts"],
packages/design-system/package.json:127:    "./kbd": {
packages/design-system/package.json:128:      "types": "./dist/server/kbd.d.ts",
packages/design-system/package.json:129:      "default": "./dist/kbd.js"
packages/design-system/src/components/parts.test.tsx:40:  Kbd,
packages/design-system/src/components/parts.test.tsx:179:  ['Kbd.Root', (p) => <Kbd.Root {...p}>K</Kbd.Root>],
