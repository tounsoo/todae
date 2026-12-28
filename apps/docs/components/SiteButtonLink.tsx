'use client';

import { Button, type ButtonRenderedProps } from '@tounsoo/todae';
import type { ReactNode } from 'react';
import { renderSiteLink } from './SiteLink';

type SiteButtonLinkProps = Omit<ButtonRenderedProps, 'render'> & {
  href: string;
  trailingIcon?: ReactNode;
};

export function SiteButtonLink({ href, trailingIcon, children, ...props }: SiteButtonLinkProps) {
  return (
    <Button.Root {...props} render={(link) => renderSiteLink({ ...link, href })}>
      {children}
      {trailingIcon ? <Button.Icon>{trailingIcon}</Button.Icon> : null}
    </Button.Root>
  );
}
