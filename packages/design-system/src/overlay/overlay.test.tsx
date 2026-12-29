import { cleanup, render, screen } from '@testing-library/react';
import { StrictMode, useLayoutEffect, useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { getTabbables } from './tabbables.js';
import { useFocusRestore } from './useFocusRestore.js';
import { isExitTransition, transitionMs } from './useOverlayPresence.js';
import { dragHeight, dragOrigin, resolveRelease } from './useSnapDrag.js';

afterEach(cleanup);

function Restore({
  active,
  restore,
  nativeReturn,
}: {
  active: boolean;
  restore?: { current: HTMLElement | null };
  nativeReturn?: boolean;
}) {
  useFocusRestore(active, { restoreTo: restore, nativeReturn });
  return active ? <button type="button">inside</button> : null;
}

function AutoFocusOverlay({ active }: { active: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const insideRef = useRef<HTMLButtonElement | null>(null);
  useFocusRestore(active, { containerRef });
  useLayoutEffect(() => {
    if (active) insideRef.current?.focus();
  }, [active]);
  return active ? (
    <div ref={containerRef}>
      <button ref={insideRef} type="button">
        inside
      </button>
    </div>
  ) : null;
}

describe('useFocusRestore', () => {
  it('returns focus to the trigger after close', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'open';
    document.body.appendChild(trigger);
    trigger.focus();
    const { rerender } = render(<Restore active />);
    screen.getByText('inside').focus();
    rerender(<Restore active={false} />);
    await Promise.resolve();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('keeps focus inside a freshly opened overlay under StrictMode and still restores the opener on close', async () => {
    const opener = document.createElement('button');
    opener.textContent = 'open';
    document.body.appendChild(opener);
    opener.focus();
    const { rerender } = render(
      <StrictMode>
        <AutoFocusOverlay active />
      </StrictMode>,
    );
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'inside' }));
    rerender(
      <StrictMode>
        <AutoFocusOverlay active={false} />
      </StrictMode>,
    );
    await Promise.resolve();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('keeps focus the person put on the opener, unless a closing dialog put it there', async () => {
    const opener = document.createElement('button');
    const restore = { current: document.createElement('button') };
    document.body.append(opener, restore.current);
    for (const nativeReturn of [false, true]) {
      opener.focus();
      const { rerender, unmount } = render(<Restore active restore={restore} nativeReturn={nativeReturn} />);
      screen.getByText('inside').focus();
      opener.focus();
      rerender(<Restore active={false} restore={restore} nativeReturn={nativeReturn} />);
      await Promise.resolve();
      expect(document.activeElement).toBe(nativeReturn ? restore.current : opener);
      unmount();
    }
    opener.remove();
    restore.current.remove();
  });

  it('keeps the opener it saw on open when restoreTo changes while open', async () => {
    const opener = document.createElement('button');
    const heading = { current: document.createElement('h2') };
    heading.current.tabIndex = -1;
    document.body.append(opener, heading.current);
    opener.focus();
    const { rerender } = render(<Restore active nativeReturn />);
    screen.getByText('inside').focus();
    rerender(<Restore active restore={heading} nativeReturn />);
    // A closing modal dialog puts focus back on its opener; restoreTo still wins.
    opener.focus();
    rerender(<Restore active={false} restore={heading} nativeReturn />);
    await Promise.resolve();
    expect(document.activeElement).toBe(heading.current);
    opener.remove();
    heading.current.remove();
  });

  it('does not move focus when it mounts closed', async () => {
    const restore = { current: document.createElement('button') };
    document.body.appendChild(restore.current);
    const { rerender } = render(<Restore active={false} restore={restore} />);
    rerender(<Restore active={false} restore={restore} />);
    await Promise.resolve();
    expect(document.activeElement).toBe(document.body);
    restore.current.remove();
  });

  it('uses fallbackTo when opened with focus on body and restores when unmounted while active', async () => {
    const fallback = { current: document.createElement('button') };
    document.body.appendChild(fallback.current);
    function WithFallback({ active }: { active: boolean }) {
      useFocusRestore(active, { fallbackTo: fallback });
      return active ? <button type="button">inside</button> : null;
    }
    const { unmount } = render(<WithFallback active />);
    screen.getByText('inside').focus();
    unmount();
    await Promise.resolve();
    expect(document.activeElement).toBe(fallback.current);
    fallback.current.remove();
  });
});

describe('getTabbables', () => {
  it('lists tabbable elements in order and skips disabled ones', () => {
    render(
      <div data-testid="box">
        <button type="button">one</button>
        <button type="button" disabled>
          skip
        </button>
        <button type="button">two</button>
      </div>,
    );
    expect(getTabbables(screen.getByTestId('box')).map((el) => el.textContent)).toEqual(['one', 'two']);
  });
});

describe('exit transition', () => {
  it('ignores bubbled child events', () => {
    const parent = document.createElement('div');
    const child = document.createElement('div');
    parent.append(child);
    expect(isExitTransition({ target: parent, currentTarget: parent, propertyName: 'opacity' }, 'opacity')).toBe(true);
    expect(isExitTransition({ target: child, currentTarget: parent, propertyName: 'opacity' }, 'opacity')).toBe(false);
    expect(isExitTransition({ target: parent, currentTarget: parent, propertyName: 'transform' }, 'opacity')).toBe(false);
    expect(isExitTransition({ target: parent, currentTarget: parent, propertyName: '' }, 'opacity')).toBe(true);
    expect(isExitTransition({ target: parent, currentTarget: null, propertyName: 'opacity' }, 'opacity')).toBe(true);
  });
});

describe('useSnapDrag math', () => {
  it('grows height when the pointer moves up', () => {
    expect(dragHeight(400, -200, 736)).toBe(600);
    expect(dragHeight(736, 200, 736)).toBe(536);
    expect(dragHeight(400, 400, 736)).toBe(0);
  });

  it('applies asymptotic rubber-band damping past upper and lower bounds', () => {
    const upperSmall = dragHeight(736, -20, 736, { upperOverdrag: 36 });
    const upperLarge = dragHeight(736, -400, 736, { upperOverdrag: 36 });
    expect(upperSmall).toBeGreaterThan(736);
    expect(upperLarge).toBeGreaterThan(upperSmall);
    expect(upperLarge).toBeLessThan(736 + 36);

    const lowerSmall = dragHeight(400, 20, 736, { minHeight: 400, lowerOverdrag: 36 });
    const lowerLarge = dragHeight(400, 400, 736, { minHeight: 400, lowerOverdrag: 36 });
    expect(lowerSmall).toBeLessThan(400);
    expect(lowerLarge).toBeLessThan(lowerSmall);
    expect(lowerLarge).toBeGreaterThan(400 - 36);

    expect(dragHeight(736, -100, 736, { upperOverdrag: 0 })).toBe(736);
  });

  it('resolves dismiss and nearest snap from a table', () => {
    const heights = { mid: 400, full: 800 };
    expect(
      resolveRelease({
        height: 150,
        velocity: 0,
        heights,
        snapPoints: ['mid', 'full'],
        dismissOnDrag: true,
      }),
    ).toBe('dismiss');
    expect(
      resolveRelease({
        height: 270,
        velocity: 0.4,
        heights,
        snapPoints: ['mid', 'full'],
        dismissOnDrag: true,
      }),
    ).toBe('dismiss');
    expect(
      resolveRelease({
        height: 700,
        velocity: -0.2,
        heights,
        snapPoints: ['mid', 'full'],
        dismissOnDrag: true,
      }),
    ).toBe('full');
    expect(
      resolveRelease({
        height: 150,
        velocity: 0,
        heights,
        snapPoints: ['full'],
        dismissOnDrag: false,
      }),
    ).toBe('full');
  });

  it('allows handle or unscrolled body only', () => {
    expect(dragOrigin({ fromHandle: true, inBody: false, scrollTop: 40 })).toBe('handle');
    expect(dragOrigin({ fromHandle: false, inBody: true, scrollTop: 0 })).toBe('body');
    expect(dragOrigin({ fromHandle: false, inBody: true, scrollTop: 12 })).toBeNull();
    expect(dragOrigin({ fromHandle: false, inBody: false, scrollTop: 0 })).toBeNull();
  });
});

describe('transitionMs', () => {
  it('reads the named property, falling back to all, and adds the delay', () => {
    const el = document.createElement('div');
    el.style.transitionProperty = 'height, transform';
    el.style.transitionDuration = '300ms, 0.28s';
    el.style.transitionDelay = '0s, 20ms';
    document.body.append(el);
    expect(transitionMs(el, 'transform')).toBe(300);
    expect(transitionMs(el, 'height')).toBe(300);
    expect(transitionMs(el, 'opacity')).toBeNull();
    el.style.transitionProperty = 'all';
    el.style.transitionDuration = '160ms';
    el.style.transitionDelay = '';
    expect(transitionMs(el, 'opacity')).toBe(160);
    el.remove();
  });
});

