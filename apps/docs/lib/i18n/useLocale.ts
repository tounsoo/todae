'use client';

import { usePathname } from 'next/navigation';
import { localeOf, type Locale } from './config';

export function useLocale(): Locale {
  return localeOf(usePathname() ?? '/');
}
