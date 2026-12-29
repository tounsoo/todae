'use client';

import { Badge, Button, Card, EmptyState, Field, Grid, Label, Stack, Text, ToggleGroup, useFocusHandoff } from '@tounsoo/todae';
import { useId, useMemo, useRef, useState } from 'react';
import type { Locale } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import type { RecipeCatalogItem, RecipeCategory } from '../lib/recipesCatalog';
import styles from './RecipesCatalog.module.css';
import { SiteLink } from './SiteLink';

type CategoryFilter = 'all' | RecipeCategory;

const CATEGORY_ORDER: readonly CategoryFilter[] = ['all', 'layouts', 'forms', 'data', 'scheduling', 'ai'];
const MAX_SHOWN_PRIMITIVES = 4;

export function RecipesCatalog({ locale, items }: { locale: Locale; items: readonly RecipeCatalogItem[] }) {
  const dict = DICTIONARIES[locale].recipesCatalog;
  const searchId = useId();
  const primitiveId = useId();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [primitive, setPrimitive] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const handoffToSearch = useFocusHandoff<HTMLDivElement>({ to: searchInputRef });

  const primitiveCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const name of item.uses) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }));
  }, [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (primitive && !item.uses.includes(primitive)) return false;
      if (!needle) return true;
      return (
        item.title.toLocaleLowerCase().includes(needle) ||
        item.slug.toLocaleLowerCase().includes(needle) ||
        item.description.toLocaleLowerCase().includes(needle) ||
        item.uses.some((name) => name.toLocaleLowerCase().includes(needle))
      );
    });
  }, [category, items, primitive, query]);

  const hasFilters = query.trim() !== '' || category !== 'all' || primitive !== '';

  const clearFilters = () => {
    setQuery('');
    setCategory('all');
    setPrimitive('');
  };

  const countLabel = hasFilters
    ? dict.count.replace('{shown}', String(filtered.length)).replace('{total}', String(items.length))
    : dict.countAll.replace('{total}', String(items.length));

  return (
    <div className={`recipes-catalog ${styles.page}`}>
      <header className={styles.header}>
        <h1 className={styles.title}>{dict.title}</h1>
        <p className={styles.lead}>{dict.lead}</p>
      </header>

      <Stack.Root className={styles.controls} gap="normal">
        <div className={styles.inputs}>
          <Field.Group>
            <Label.Root htmlFor={searchId}>{dict.filterLabel}</Label.Root>
            <Field.Root id={searchId}>
              <Field.TextInput
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder={dict.filterPlaceholder}
              />
            </Field.Root>
          </Field.Group>
          <Field.Group>
            <Label.Root htmlFor={primitiveId}>{dict.primitiveLabel}</Label.Root>
            <Field.Root id={primitiveId}>
              <Field.Select value={primitive} onChange={(event) => setPrimitive(event.currentTarget.value)}>
                <option value="">{dict.allPrimitives}</option>
                {primitiveCounts.map(([name, count]) => (
                  <option key={name} value={name}>
                    {`${name} (${count})`}
                  </option>
                ))}
              </Field.Select>
            </Field.Root>
          </Field.Group>
        </div>

        <div className={styles.categoryRow}>
          <ToggleGroup.Root
            required
            aria-label={dict.categoryLabel}
            value={category}
            onValueChange={(next) => {
              if (next) setCategory(next as CategoryFilter);
            }}
          >
            {CATEGORY_ORDER.map((value) => (
              <ToggleGroup.Item key={value} value={value}>
                {dict.categories[value]}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          {hasFilters ? (
            <div ref={handoffToSearch}>
              <Button.Root variant="ghost" onClick={clearFilters}>
                {dict.clearFilters}
              </Button.Root>
            </div>
          ) : null}
        </div>
      </Stack.Root>

      <div className={styles.statusRow}>
        <Text.Root tone="muted" variant="label" role="status">
          {countLabel}
        </Text.Root>
      </div>

      {filtered.length === 0 ? (
        <div ref={handoffToSearch}>
          <EmptyState.Root>
            <EmptyState.Title as="h2">{dict.emptyTitle}</EmptyState.Title>
            <EmptyState.Description>{dict.emptyBody}</EmptyState.Description>
            <EmptyState.Actions>
              <Button.Root variant="secondary" onClick={clearFilters}>
                {dict.clearFilters}
              </Button.Root>
            </EmptyState.Actions>
          </EmptyState.Root>
        </div>
      ) : (
        <Grid.Root minItemSize="20rem">
          {filtered.map((item) => {
            const shown = item.uses.slice(0, MAX_SHOWN_PRIMITIVES);
            const overflow = item.uses.length - shown.length;
            return (
              <Card.Root key={item.slug} className={styles.card}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    <SiteLink className={styles.cardLink} href={item.href}>
                      {item.title}
                    </SiteLink>
                  </h2>
                  <Badge.Root tone="info">{dict.categories[item.category]}</Badge.Root>
                </div>
                <p className={styles.cardDesc}>{item.description}</p>
                {shown.length > 0 ? (
                  <ul role="list" className={styles.uses} aria-label={dict.usesLabel}>
                    {shown.map((name) => (
                      <li key={name}>
                        <Badge.Root tone="neutral">{name}</Badge.Root>
                      </li>
                    ))}
                    {overflow > 0 ? (
                      <li>
                        <Badge.Root tone="neutral">{dict.morePrimitives.replace('{count}', String(overflow))}</Badge.Root>
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </Card.Root>
            );
          })}
        </Grid.Root>
      )}
    </div>
  );
}
