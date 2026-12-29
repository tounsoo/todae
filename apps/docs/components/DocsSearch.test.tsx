// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSearchIndex } from '../lib/searchIndex';
import { DocsSearch } from './DocsSearch';

const nav = vi.hoisted(() => ({ path: '/button', push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ push: nav.push }),
}));

afterEach(() => {
  cleanup();
  nav.path = '/button';
  nav.push.mockReset();
});

describe('DocsSearch', () => {
  it('indexes all recipes and components with searchable primitive keywords in English and Korean', () => {
    const en = getSearchIndex('en');
    const ko = getSearchIndex('ko');
    expect(en.some((entry) => entry.href === '/recipes')).toBe(true);
    expect(ko.some((entry) => entry.href === '/ko/recipes')).toBe(true);
    const notif = en.find((entry) => entry.href === '/recipes/notification-center');
    expect(notif?.keywords).toContain('Drilldown');
    expect(notif?.keywords).toContain('useFocusHandoff');
  });

  it('opens on Ctrl+K, searches by title and used primitive, and navigates on selection', () => {
    const items = getSearchIndex('en');
    render(<DocsSearch locale="en" items={items} />);
    const event = new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => {
      document.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);

    const input = screen.getByRole('combobox', { name: 'Search documentation' });
    fireEvent.change(input, { target: { value: 'useFocusHandoff' } });
    const option = screen.getByRole('option', { name: /Notification center/ });
    fireEvent.click(option);
    expect(nav.push).toHaveBeenCalledWith('/recipes/notification-center');
  });

  it('supports Field child pages, Korean category search, empty state, and keyboard Enter selection', () => {
    const koItems = getSearchIndex('ko');
    render(<DocsSearch locale="ko" items={koItems} />);
    fireEvent.click(screen.getByRole('button', { name: /검색/ }));
    const input = screen.getByRole('combobox', { name: '문서 검색' });

    fireEvent.change(input, { target: { value: '일정' } });
    expect(screen.getByRole('option', { name: /Event calendar/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Scheduler/ })).toBeTruthy();

    fireEvent.change(input, { target: { value: 'Field.Select' } });
    expect(screen.getByRole('option', { name: /Field\.Select/ })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(nav.push).toHaveBeenCalledWith('/ko/field/select');

    fireEvent.click(screen.getByRole('button', { name: /검색/ }));
    const reopened = screen.getByRole('combobox', { name: '문서 검색' });
    fireEvent.change(reopened, { target: { value: 'zzzz-no-such-page' } });
    expect(screen.getByRole('status').textContent).toBe('일치하는 페이지가 없습니다.');
  });

  it.each(['/playground', '/ko/playground', '/recipes/command-palette', '/utilities/use-hotkey'])(
    'yields Ctrl+K and Meta+K on %s while keeping the button clickable',
    (route) => {
      nav.path = route;
      const items = getSearchIndex('en');
      render(<DocsSearch locale="en" items={items} />);
      for (const init of [
        { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true },
        { key: 'k', code: 'KeyK', metaKey: true, bubbles: true, cancelable: true },
      ]) {
        const event = new KeyboardEvent('keydown', init);
        act(() => {
          document.dispatchEvent(event);
        });
        expect(event.defaultPrevented).toBe(false);
      }

      fireEvent.click(screen.getByRole('button', { name: 'Search' }));
      expect(screen.getByRole('combobox', { name: 'Search documentation' })).toBeTruthy();
    },
  );
});
