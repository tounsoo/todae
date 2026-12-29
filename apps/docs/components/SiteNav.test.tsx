// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteNav } from './SiteNav';

const path = vi.hoisted(() => ({ current: '/chip-list' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));

describe('SiteNav', () => {
  afterEach(() => {
    cleanup();
    path.current = '/chip-list';
  });

  it('scopes the sidebar to Components and Utilities on component and utility pages', () => {
    render(<SiteNav locale="en" />);
    const nav = screen.getByRole('navigation', { name: 'Site' });
    expect(screen.getAllByRole('list')).toHaveLength(3);
    for (const name of ['Components', 'Utilities']) {
      expect(screen.getByRole('list', { name })).toBeTruthy();
      expect(screen.getByText(name).tagName).toBe('SPAN');
    }
    expect(screen.queryByRole('list', { name: 'Foundations' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Recipes' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Tools' })).toBeNull();
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toBe('ChipList');
    expect(nav.textContent).not.toContain('Recipes:');
    const hrefsIn = (name: string) =>
      [...screen.getByRole('list', { name }).querySelectorAll('a')].map((link) => link.getAttribute('href'));
    expect(hrefsIn('Components')).not.toContain('/composition');
  });

  it('scopes the sidebar to Foundations and Tools on guide pages', () => {
    path.current = '/guides/get-started';
    render(<SiteNav locale="en" />);
    expect(screen.getAllByRole('list')).toHaveLength(2);
    expect(screen.getByRole('list', { name: 'Foundations' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Tools' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Components' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Recipes' })).toBeNull();
    const hrefs = [...screen.getByRole('list', { name: 'Foundations' }).querySelectorAll('a')].map((link) =>
      link.getAttribute('href'),
    );
    expect(hrefs).toEqual([
      '/guides/get-started',
      '/guides/build-on-todae',
      '/composition',
      '/tokens',
      '/guides/css-layers',
      '/platform',
      '/guides/performance',
      '/guides/a2ui',
    ]);
  });

  it('scopes the sidebar to one flat Recipes list with All recipes first on recipe pages', () => {
    path.current = '/recipes';
    render(<SiteNav locale="en" />);
    expect(screen.getAllByRole('list')).toHaveLength(1);
    const list = screen.getByRole('list', { name: 'Recipes' });
    const links = [...list.querySelectorAll('a')];
    expect(links[0]?.getAttribute('href')).toBe('/recipes');
    expect(links[0]?.textContent).toBe('All recipes');
    expect(links[0]?.getAttribute('aria-current')).toBe('page');
    expect(list.querySelectorAll('details')).toHaveLength(0);
    cleanup();

    path.current = '/recipes/data-table';
    render(<SiteNav locale="en" />);
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.getAttribute('href'))).toEqual(['/recipes/data-table']);
  });

  it('keeps group label ids unique for a second copy', () => {
    const { container } = render(
      <>
        <SiteNav locale="en" scope="all" />
        <SiteNav locale="en" scope="all" />
      </>,
    );
    const ids = [...container.querySelectorAll('ul[aria-labelledby]')].map((list) => list.getAttribute('aria-labelledby'));
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(document.getElementById(id ?? '')).not.toBeNull();
  });

  it('nests child pages under their parent link, open on the parent or a child', () => {
    const fieldPages = () => {
      const field = screen.getByRole('link', { name: 'Field' });
      const details = field.parentElement?.querySelector('details');
      return { field, details, links: [...(details?.querySelectorAll('ul a') ?? [])] };
    };
    render(<SiteNav locale="en" />);
    const closed = fieldPages();
    expect(closed.field.getAttribute('href')).toBe('/field');
    expect(closed.details?.open).toBe(false);
    expect(closed.details?.querySelector('summary')?.textContent).toBe('Field pages');
    expect(closed.links.map((link) => link.getAttribute('href'))).toEqual([
      '/field/chip-input',
      '/field/date-input',
      '/field/date-range-input',
      '/field/date-time-input',
      '/field/number-input',
      '/field/one-time-code',
      '/field/picker',
      '/field/select',
      '/field/textarea',
      '/field/text-input',
      '/field/time-input',
    ]);
    cleanup();

    path.current = '/field';
    render(<SiteNav locale="en" />);
    expect(fieldPages().details?.open).toBe(true);
    expect(fieldPages().field.getAttribute('aria-current')).toBe('page');
    cleanup();

    path.current = '/field/select';
    render(<SiteNav locale="en" />);
    const open = fieldPages();
    expect(open.details?.open).toBe(true);
    expect(open.field.getAttribute('aria-current')).toBeNull();
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.getAttribute('href'))).toEqual(['/field/select']);
  });
});
