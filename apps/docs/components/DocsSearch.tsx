'use client';

import {
  Button,
  Dialog,
  Field,
  Kbd,
  OptionList,
  Text,
  useCombobox,
  useHotkey,
  type ComboboxFilterOptions,
  type ComboboxOption,
} from '@tounsoo/todae';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { stripLocale, type Locale } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import type { DocsSearchEntry } from '../lib/searchIndex';
import { SearchIcon } from './icons';

const DEMO_MOD_K_PATHS = new Set(['/playground', '/recipes/command-palette', '/utilities/use-hotkey']);
const DEFAULT_LIMIT = 12;
const SEARCH_LIMIT = 24;

export function DocsSearch({ locale, items }: { locale: Locale; items: readonly DocsSearchEntry[] }) {
  const dict = DICTIONARIES[locale].search;
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const bare = stripLocale(pathname);
  const hotkeyEnabled = !DEMO_MOD_K_PATHS.has(bare);

  const byHref = useMemo(() => new Map(items.map((item) => [item.href, item])), [items]);
  const options = useMemo<ComboboxOption[]>(
    () => items.map((item) => ({ value: item.href, label: item.title })),
    [items],
  );

  const filterOptions = useMemo<ComboboxFilterOptions>(
    () => (allOptions, rawQuery) => {
      const needle = rawQuery.trim().toLocaleLowerCase();
      if (!needle) return allOptions.slice(0, DEFAULT_LIMIT);
      const exactOrPrefix: ComboboxOption[] = [];
      const titleMatch: ComboboxOption[] = [];
      const keywordMatch: ComboboxOption[] = [];
      const descMatch: ComboboxOption[] = [];
      for (const option of allOptions) {
        const entry = byHref.get(option.value);
        if (!entry) continue;
        const title = entry.title.toLocaleLowerCase();
        if (title.startsWith(needle)) {
          exactOrPrefix.push(option);
        } else if (title.includes(needle)) {
          titleMatch.push(option);
        } else if (
          entry.section.toLocaleLowerCase().includes(needle) ||
          entry.keywords.toLocaleLowerCase().includes(needle)
        ) {
          keywordMatch.push(option);
        } else if (entry.description.toLocaleLowerCase().includes(needle)) {
          descMatch.push(option);
        }
      }
      return [...exactOrPrefix, ...titleMatch, ...keywordMatch, ...descMatch].slice(0, SEARCH_LIMIT);
    },
    [byHref],
  );

  const cb = useCombobox({
    options,
    filterOptions,
    presentation: 'dialog',
    value: null,
    onValueChange: (href: string | null) => {
      if (!href) return;
      router.push(href);
    },
  });

  useHotkey(
    ['Control+K', 'Meta+K'],
    () => {
      if (!cb.open) cb.setOpen(true);
    },
    { enabled: hotkeyEnabled },
  );

  return (
    <>
      <Button.Root
        {...cb.getTriggerProps()}
        className="topbar-search"
        variant="secondary"
        aria-keyshortcuts={hotkeyEnabled ? 'Control+K Meta+K' : undefined}
      >
        <Button.Icon>
          <SearchIcon size={15} />
        </Button.Icon>
        <span className="topbar-search-label">{dict.button}</span>
        {hotkeyEnabled ? (
          <Kbd.Root className="topbar-search-kbd" aria-hidden="true">
            ⌘K
          </Kbd.Root>
        ) : null}
      </Button.Root>
      <Dialog.Root {...cb.getDialogProps()} className="docs-search-dialog" aria-label={dict.input}>
        <Field.Root id={cb.ids.input} aria-label={dict.input}>
          <Field.TextInput {...cb.getInputProps()} placeholder={dict.placeholder} />
        </Field.Root>
        <OptionList.Root {...cb.getListboxProps({ 'aria-label': dict.input })} hidden={cb.isEmpty}>
          {cb.items.map((item) => {
            if (item.kind !== 'option') return null;
            const entry = byHref.get(item.option.value);
            return (
              <OptionList.Option key={item.id} {...cb.getOptionProps(item)}>
                {item.option.label}
                {entry ? <OptionList.OptionDetail>{entry.section}</OptionList.OptionDetail> : null}
              </OptionList.Option>
            );
          })}
        </OptionList.Root>
        <Text.Root tone="muted" role="status">
          {cb.isEmpty ? dict.empty : ''}
        </Text.Root>
      </Dialog.Root>
    </>
  );
}
