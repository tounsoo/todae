// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getRecipeCatalog, RECIPE_CATEGORIES } from '../lib/recipesCatalog';
import { RecipesCatalog } from './RecipesCatalog';
import { SITE_GROUPS } from './siteGroups';

afterEach(cleanup);

describe('RecipesCatalog', () => {
  it('assigns an explicit category to every recipe in SITE_GROUPS', () => {
    const recipeLinks = SITE_GROUPS.find((group) => group.id === 'recipes')?.links ?? [];
    expect(recipeLinks.length).toBeGreaterThan(20);
    for (const [href] of recipeLinks) {
      const slug = href.replace(/^\/recipes\//, '');
      expect(RECIPE_CATEGORIES[slug], slug).toBeTruthy();
    }
  });

  it('loads localized English and Korean catalogs with descriptions and used primitives', () => {
    const en = getRecipeCatalog('en');
    const ko = getRecipeCatalog('ko');
    expect(en.length).toBe(SITE_GROUPS.find((group) => group.id === 'recipes')?.links.length);
    expect(ko.length).toBe(en.length);
    for (const item of en) {
      expect(item.href).toBe(`/recipes/${item.slug}`);
      expect(item.description.length).toBeGreaterThan(10);
      expect(item.uses.length).toBeGreaterThan(0);
    }
    const boilerplate = /^패키지 네임스페이스가 아니[라인]+ 레시피입니다\.?$/;
    for (const item of ko) {
      expect(item.href).toBe(`/ko/recipes/${item.slug}`);
      expect(item.description.length).toBeGreaterThan(15);
      expect(item.description, item.slug).toMatch(/[가-힣]/);
      expect(boilerplate.test(item.description.trim()), `${item.slug}: ${item.description}`).toBe(false);
    }
  });

  it('filters by query, category, and primitive, and hands focus back on clear', async () => {
    const items = getRecipeCatalog('en');
    render(<RecipesCatalog locale="en" items={items} />);
    expect(screen.getByRole('status').textContent).toBe(`${items.length} recipes`);

    const search = screen.getByRole('searchbox', { name: 'Filter recipes' });
    fireEvent.change(search, { target: { value: 'notification' } });
    expect(screen.getByRole('link', { name: 'Notification center' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Data table' })).toBeNull();

    const clearBtn = screen.getByRole('button', { name: 'Clear filters' });
    clearBtn.focus();
    fireEvent.click(clearBtn);
    await Promise.resolve();
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('status').textContent).toBe(`${items.length} recipes`);

    fireEvent.click(screen.getByRole('button', { name: 'Scheduling' }));
    expect(screen.getByRole('link', { name: 'Event calendar' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Scheduler' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Kanban' })).toBeNull();

    const select = screen.getByRole('combobox', { name: 'Uses primitive' });
    fireEvent.change(select, { target: { value: 'Calendar' } });
    expect(screen.getByRole('link', { name: 'Event calendar' })).toBeTruthy();

    fireEvent.change(search, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByRole('heading', { level: 2, name: 'No matching recipes' })).toBeTruthy();
    const emptyClear = screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!;
    emptyClear.focus();
    fireEvent.click(emptyClear);
    await Promise.resolve();
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('status').textContent).toBe(`${items.length} recipes`);
  });
});
