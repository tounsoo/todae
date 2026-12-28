import type { ComponentPropsWithRef, HTMLAttributes, Ref } from 'react';
import { cx } from '../internal/cx.js';
import styles from './EmptyState.module.css';

/** The element a title renders: a heading level that fits the page, or `p` for a title that should stay out of the outline. */
export type EmptyStateTitleAs = 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p';

/**
 * What a list, table or search shows when it has nothing. A `div` with no role, so it is not announced when it appears; takes native `div` attributes.
 */
export type EmptyStateRootProps = ComponentPropsWithRef<'div'>;
export type EmptyStateIconProps = ComponentPropsWithRef<'span'>;
export type EmptyStateTitleProps = { as?: EmptyStateTitleAs; ref?: Ref<HTMLElement> } & HTMLAttributes<HTMLElement>;
export type EmptyStateDescriptionProps = ComponentPropsWithRef<'div'>;
export type EmptyStateActionsProps = ComponentPropsWithRef<'div'>;

function Root({ className, ...props }: EmptyStateRootProps) {
  return <div {...props} className={cx(styles.root, className)} />;
}

function Icon({ className, ...props }: EmptyStateIconProps) {
  return <span aria-hidden {...props} className={cx(styles.icon, className)} />;
}

function Title({ as: Tag = 'h2', className, ref, ...props }: EmptyStateTitleProps) {
  // Each tag's element type extends HTMLElement; the ref is typed to the common base.
  return <Tag {...props} ref={ref as Ref<HTMLHeadingElement>} className={cx(styles.title, className)} />;
}

function Description({ className, ...props }: EmptyStateDescriptionProps) {
  return <div {...props} className={cx(styles.description, className)} />;
}

function Actions({ className, ...props }: EmptyStateActionsProps) {
  return <div {...props} className={cx(styles.actions, className)} />;
}

export const EmptyState = { Root, Icon, Title, Description, Actions } as const;
