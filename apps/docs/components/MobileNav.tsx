'use client';

import { Button, Drawer, ToggleGroup } from '@tounsoo/todae';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { Locale } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import { MenuIcon } from './icons';
import { scopeOfPath, type NavScope } from './siteGroups';
import { SiteNav } from './SiteNav';
import { ThemeSwitcher } from './ThemeSwitcher';

/** The sidebar in a drawer, for screens too narrow to show it. */
export function MobileNav({ locale }: { locale: Locale }) {
  const dict = DICTIONARIES[locale];
  const [open, setOpen] = useState(false);
  // A client-side navigation keeps the drawer mounted, so it closes when the path changes, such as on Back.
  // Null outside the app router, such as in a component test.
  const path = usePathname() ?? '/';
  const [openPath, setOpenPath] = useState(path);
  const [drawerScope, setDrawerScope] = useState<NavScope>(() => scopeOfPath(path));
  if (path !== openPath) {
    setOpenPath(path);
    setOpen(false);
    setDrawerScope(scopeOfPath(path));
  }
  const handleOpenChange = (next: boolean) => {
    if (next) setDrawerScope(scopeOfPath(path));
    setOpen(next);
  };
  return (
    <div className="mobile-nav">
      <Button.Root
        className="mobile-nav-trigger"
        variant="ghost"
        aria-label={dict.openMenu}
        aria-haspopup="dialog"
        onClick={() => handleOpenChange(true)}
      >
        <Button.Icon>
          <MenuIcon />
        </Button.Icon>
      </Button.Root>
      <Drawer.Root open={open} onOpenChange={handleOpenChange} side="start" className="mobile-nav-drawer">
        <Drawer.Header>
          <Drawer.Title>Todae</Drawer.Title>
          <Drawer.Close aria-label={dict.closeMenu} />
        </Drawer.Header>
        {/* Following one of its links closes it too, even a link to this page, which leaves the path as it is. */}
        <Drawer.Body
          onClick={(event) => {
            // A modified click opens the link elsewhere and leaves this page, and the drawer, as they are.
            const elsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
            if (!elsewhere && (event.target as Element).closest('a[href]')) setOpen(false);
          }}
        >
          <ToggleGroup.Root
            required
            className="mobile-nav-scopes"
            aria-label={dict.mainNav}
            value={drawerScope}
            onValueChange={(next) => {
              if (next) setDrawerScope(next as NavScope);
            }}
          >
            <ToggleGroup.Item value="guides">{dict.topLinks.start}</ToggleGroup.Item>
            <ToggleGroup.Item value="components">{dict.topLinks.components}</ToggleGroup.Item>
            <ToggleGroup.Item value="recipes">{dict.topLinks.recipes}</ToggleGroup.Item>
          </ToggleGroup.Root>
          <SiteNav locale={locale} scope={drawerScope} />
        </Drawer.Body>
        {/* The top bar hides its theme switch on the narrowest screens; the drawer keeps one. */}
        <Drawer.Footer>
          <ThemeSwitcher locale={locale} />
        </Drawer.Footer>
      </Drawer.Root>
    </div>
  );
}
