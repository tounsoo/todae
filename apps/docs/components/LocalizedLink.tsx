'use client';

import type { ComponentProps } from 'react';
import { localizePath } from '../lib/i18n/config';
import { useLocale } from '../lib/i18n/useLocale';
import { SiteLink } from './SiteLink';

export function LocalizedLink({ href, ...props }: ComponentProps<'a'>) {
  const locale = useLocale();
  return <SiteLink {...props} href={href === undefined ? undefined : localizePath(href, locale)} />;
}
