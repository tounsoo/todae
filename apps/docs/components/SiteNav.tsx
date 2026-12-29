'use client';

import { GlyphsProvider, Nav } from '@tounsoo/todae';
import { usePathname } from 'next/navigation';
import { localizePath, type Locale } from '../lib/i18n/config';
import { DICTIONARIES, localizedGroups } from '../lib/i18n/dictionaries';
import { ChevronIcon } from './icons';
import { RECIPES_INDEX, SCOPE_GROUP_IDS, scopeOfPath, type NavScope } from './siteGroups';
import { renderSiteLink } from './SiteLink';

const GLYPHS = { chevron: <ChevronIcon /> };

/**
 * The sidebar, built from Nav. Scoped to the active top-level section by default so Guides,
 * Components + Utilities, and Recipes each stay focused.
 */
export function SiteNav({ locale, scope }: { locale: Locale; scope?: NavScope | 'all' }) {
  const path = usePathname();
  const dict = DICTIONARIES[locale];
  const activeScope = scope ?? scopeOfPath(path);
  const groups = localizedGroups(locale).filter(
    (group) => activeScope === 'all' || SCOPE_GROUP_IDS[activeScope].includes(group.id),
  );
  const recipesIndexHref = localizePath(RECIPES_INDEX, locale);

  return (
    <GlyphsProvider glyphs={GLYPHS}>
      <Nav.Root className="site-nav" aria-label={dict.siteNav}>
        {groups.map((group) => (
          <Nav.Group key={group.id} label={group.label}>
            {group.id === 'recipes' ? (
              <Nav.Item key={recipesIndexHref}>
                <Nav.Link
                  href={recipesIndexHref}
                  render={renderSiteLink}
                  aria-current={path === recipesIndexHref ? 'page' : undefined}
                >
                  {dict.recipesCatalog.allRecipes}
                </Nav.Link>
              </Nav.Item>
            ) : null}
            {group.links.map(([href, label, children]) => (
              <Nav.Item key={href}>
                <Nav.Link href={href} render={renderSiteLink} aria-current={path === href ? 'page' : undefined}>
                  {label}
                </Nav.Link>
                {children.length > 0 ? (
                  <Nav.Branch
                    label={dict.subpages.replace('{name}', () => label)}
                    open={path === href || children.some(([child]) => child === path)}
                  >
                    {children.map(([childHref, childLabel]) => (
                      <Nav.Item key={childHref}>
                        <Nav.Link
                          href={childHref}
                          render={renderSiteLink}
                          aria-current={path === childHref ? 'page' : undefined}
                        >
                          {childLabel}
                        </Nav.Link>
                      </Nav.Item>
                    ))}
                  </Nav.Branch>
                ) : null}
              </Nav.Item>
            ))}
          </Nav.Group>
        ))}
      </Nav.Root>
    </GlyphsProvider>
  );
}
