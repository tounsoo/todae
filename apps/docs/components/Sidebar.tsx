'use client';

import { ScrollArea } from '@tounsoo/todae';
import type { Locale } from '../lib/i18n/config';
import { SiteNav } from './SiteNav';

export function Sidebar({ locale }: { locale: Locale }) {
  return (
    <aside className="sidebar">
      <ScrollArea.Root className="sidebar-scroll" focusable={false}>
        <SiteNav locale={locale} />
      </ScrollArea.Root>
    </aside>
  );
}
