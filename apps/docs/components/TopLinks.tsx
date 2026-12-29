'use client';

import { Stack } from '@tounsoo/todae/stack';
import { usePathname } from 'next/navigation';
import { localizePath, stripLocale, type Locale } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import { RECIPES_INDEX, scopeOfPath, SITE_GROUPS } from './siteGroups';
import { SiteLink } from './SiteLink';

const FIRST_COMPONENT = SITE_GROUPS.find((group) => group.id === 'components')?.links[0]?.[0] ?? '/';

export function TopLinks({ locale }: { locale: Locale }) {
  const dict = DICTIONARIES[locale];
  const bare = stripLocale(usePathname() ?? '/');
  const scope = scopeOfPath(bare);
  const top = [
    ['/guides/get-started', dict.topLinks.start, bare !== '/' && bare !== '/playground' && scope === 'guides'],
    [FIRST_COMPONENT, dict.topLinks.components, scope === 'components'],
    [RECIPES_INDEX, dict.topLinks.recipes, scope === 'recipes'],
    ['/playground', dict.topLinks.playground, bare === '/playground'],
  ] as const;

  return (
    <nav className="top-links" aria-label={dict.mainNav}>
      <Stack.Root as="ul" direction="row" gap="condensed">
        {top.map(([href, label, active]) => (
          <li key={href}>
            <SiteLink href={localizePath(href, locale)} aria-current={active ? 'true' : undefined}>
              {label}
            </SiteLink>
          </li>
        ))}
      </Stack.Root>
    </nav>
  );
}
