import type { ComponentPropsWithRef } from 'react';
import { cx } from '../internal/cx.js';
import styles from './Separator.module.css';

/** Direction the rule runs. Horizontal separates stacked content; vertical separates content side by side. */
export type SeparatorOrientation = 'horizontal' | 'vertical';

/** A native `hr`, the thematic break between groups of content. It keeps the separator role. */
export type SeparatorRootProps = ComponentPropsWithRef<'hr'> & {
  /** Direction the rule runs. Vertical sets `aria-orientation="vertical"` and stretches across a flex or grid row. Default: `"horizontal"`. */
  orientation?: SeparatorOrientation;
};

function Root({
  orientation = 'horizontal',
  className,
  'aria-orientation': ariaOrientation,
  ...props
}: SeparatorRootProps) {
  const vertical = orientation === 'vertical';
  return (
    <hr
      {...props}
      aria-orientation={ariaOrientation ?? (vertical ? 'vertical' : undefined)}
      data-orientation={vertical ? 'vertical' : undefined}
      className={cx(styles.root, className)}
    />
  );
}

export const Separator = { Root } as const;
