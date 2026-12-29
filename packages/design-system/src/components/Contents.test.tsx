import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StringsProvider } from '../providers/StringsProvider.js';
import { DEFAULT_STRINGS } from '../providers/strings.js';
import { Contents } from './Contents.js';
import type { LinkRenderProps } from './Link.js';

afterEach(cleanup);

describe('Contents', () => {
  it('is a nav landmark named by the contents string, holding a list with nested lists', () => {
    render(
      <Contents.Root>
        <Contents.Item>
          <Contents.Link href="#usage">Usage</Contents.Link>
          <Contents.List>
            <Contents.Item>
              <Contents.Link href="#sizes">Sizes</Contents.Link>
            </Contents.Item>
          </Contents.List>
        </Contents.Item>
      </Contents.Root>,
    );
    const nav = screen.getByRole('navigation', { name: 'On this page' });
    const [top, nested] = within(nav).getAllByRole('list');
    expect(top!.contains(nested!)).toBe(true);
    expect(within(nested!).getByRole('link', { name: 'Sizes' }).getAttribute('href')).toBe('#sizes');
  });

  it('takes its name from a visible label, aria-label, or StringsProvider', () => {
    const { rerender } = render(<Contents.Root label="In this guide" />);
    const nav = screen.getByRole('navigation', { name: 'In this guide' });
    expect(nav.hasAttribute('aria-label')).toBe(false);
    rerender(<Contents.Root label="In this guide" aria-label="Sections" />);
    expect(screen.getByRole('navigation', { name: 'In this guide' })).toBeTruthy();
    rerender(<Contents.Root aria-label="Sections" />);
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeTruthy();
    rerender(
      <StringsProvider strings={{ ...DEFAULT_STRINGS, contents: '이 페이지의 내용' }}>
        <Contents.Root />
      </StringsProvider>,
    );
    expect(screen.getByRole('navigation', { name: '이 페이지의 내용' })).toBeTruthy();
  });

  it('lets an aria-current you pass win, and hands a router every prop it would put on the a', () => {
    let received: LinkRenderProps = {};
    render(
      <Contents.Root>
        <Contents.Item>
          <Contents.Link
            href="#one"
            aria-current="false"
            render={(props) => {
              received = props;
              return <a {...props} />;
            }}
          >
            One
          </Contents.Link>
        </Contents.Item>
      </Contents.Root>,
    );
    expect(received.href).toBe('#one');
    expect(received['aria-current']).toBe('false');
    expect(typeof received.onClick).toBe('function');
  });

  it('throws when a link renders outside Contents.Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Contents.Link href="#a">A</Contents.Link>)).toThrow('Contents.Link must be rendered inside Contents.Root');
    vi.restoreAllMocks();
  });

  it('scrolls an overflowing ancestor scroller directly only when scroll is container', () => {
    const scrollTo = vi.fn();
    const { rerender } = render(
      <div>
        <Contents.Root>
          <Contents.Item>
            <Contents.Link href="#sec-2">Section 2</Contents.Link>
          </Contents.Item>
        </Contents.Root>
        <div data-testid="box" style={{ overflowY: 'auto', scrollPaddingBlockStart: '12px' }}>
          <h2 id="sec-2" style={{ scrollMarginBlockStart: '8px' }}>
            Section 2
          </h2>
        </div>
      </div>,
    );
    const box = screen.getByTestId('box');
    const heading = document.getElementById('sec-2')!;
    Object.defineProperty(box, 'scrollHeight', { value: 600, configurable: true });
    Object.defineProperty(box, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(box, 'scrollTop', { value: 40, writable: true, configurable: true });
    box.scrollTo = scrollTo;
    box.getBoundingClientRect = () => ({ top: 100, bottom: 300, left: 0, right: 300, width: 300, height: 200, x: 0, y: 100, toJSON: () => {} });
    heading.getBoundingClientRect = () => ({ top: 280, bottom: 310, left: 0, right: 300, width: 300, height: 30, x: 0, y: 280, toJSON: () => {} });

    const defaultLink = screen.getByRole('link', { name: 'Section 2' });
    expect(defaultLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();

    rerender(
      <div>
        <Contents.Root scroll="container">
          <Contents.Item>
            <Contents.Link href="#sec-2">Section 2</Contents.Link>
          </Contents.Item>
        </Contents.Root>
        <div data-testid="box" style={{ overflowY: 'auto', scrollPaddingBlockStart: '12px' }}>
          <h2 id="sec-2" style={{ scrollMarginBlockStart: '8px' }}>
            Section 2
          </h2>
        </div>
      </div>,
    );
    const containerLink = screen.getByRole('link', { name: 'Section 2' });
    expect(containerLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))).toBe(false);
    expect(scrollTo).toHaveBeenCalledWith({ top: 200, behavior: 'instant' });

    box.style.scrollBehavior = 'smooth';
    const originalMatchMedia = window.matchMedia;
    let reduced = false;
    window.matchMedia = ((query: string) =>
      ({ matches: query === '(prefers-reduced-motion: reduce)' && reduced }) as MediaQueryList) as typeof window.matchMedia;
    try {
      scrollTo.mockClear();
      expect(containerLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))).toBe(false);
      expect(scrollTo).toHaveBeenCalledWith({ top: 200, behavior: 'smooth' });

      reduced = true;
      scrollTo.mockClear();
      expect(containerLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))).toBe(false);
      expect(scrollTo).toHaveBeenCalledWith({ top: 200, behavior: 'instant' });
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
