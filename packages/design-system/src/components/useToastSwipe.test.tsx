import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetMatchMedia, setMatchMedia } from '../test/setup.js';
import { Toast, type ToastPlacement, type ToastSwipeDirection } from './Toast.js';
import { createToaster } from './toaster.js';
import { resolveSwipeDirection, shouldDismissSwipe, swipeOffset, swipeOpacity } from './useToastSwipe.js';

afterEach(() => {
  cleanup();
  resetMatchMedia();
  vi.useRealTimers();
});

async function flushHost() {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

describe('useToastSwipe math', () => {
  it('resolves swipe direction from placement and writing direction', () => {
    expect(resolveSwipeDirection('auto', 'bottom-end', false)).toEqual({ axis: 'y', sign: 1 });
    expect(resolveSwipeDirection('auto', 'top-center', false)).toEqual({ axis: 'y', sign: -1 });
    expect(resolveSwipeDirection('down', 'top-start', false)).toEqual({ axis: 'y', sign: 1 });
    expect(resolveSwipeDirection('up', 'bottom-end', false)).toEqual({ axis: 'y', sign: -1 });
    expect(resolveSwipeDirection('end', 'bottom-end', false)).toEqual({ axis: 'x', sign: 1 });
    expect(resolveSwipeDirection('end', 'bottom-end', true)).toEqual({ axis: 'x', sign: -1 });
    expect(resolveSwipeDirection('start', 'bottom-start', false)).toEqual({ axis: 'x', sign: -1 });
    expect(resolveSwipeDirection('start', 'bottom-start', true)).toEqual({ axis: 'x', sign: 1 });
    expect(resolveSwipeDirection('none', 'bottom-end', false)).toBeNull();
  });

  it('tracks 1:1 in the dismiss direction and rubber-bands in the opposite direction', () => {
    expect(swipeOffset(50, 1, 24)).toBe(50);
    const damped = swipeOffset(-120, 1, 24);
    expect(damped).toBeLessThan(0);
    expect(damped).toBeGreaterThan(-24);
    expect(swipeOffset(-120, 1, 0)).toBe(-0);
  });

  it('commits dismissal on distance or flick velocity and fades opacity only toward dismiss', () => {
    expect(shouldDismissSwipe({ offset: 60, sign: 1, velocity: 0, size: 100 })).toBe(true);
    expect(shouldDismissSwipe({ offset: 20, sign: 1, velocity: 0.6, size: 100 })).toBe(true);
    expect(shouldDismissSwipe({ offset: 15, sign: 1, velocity: 0, size: 100 })).toBe(false);
    expect(shouldDismissSwipe({ offset: -50, sign: 1, velocity: -0.5, size: 100 })).toBe(false);

    expect(swipeOpacity(0, 1, 100)).toBe(1);
    expect(swipeOpacity(-20, 1, 100)).toBe(1);
    expect(swipeOpacity(60, 1, 120)).toBeLessThan(1);
    expect(swipeOpacity(60, 1, 120)).toBeGreaterThanOrEqual(0.15);
  });
});

describe('Toast swipe-to-dismiss', () => {
  function mountToast({
    placement = 'bottom-end',
    swipeDirection = 'auto',
    layout = 'list',
    duration = Infinity,
  }: {
    placement?: ToastPlacement;
    swipeDirection?: ToastSwipeDirection;
    layout?: 'list' | 'stack';
    duration?: number;
  } = {}) {
    const toaster = createToaster({ duration });
    render(
      <Toast.Region toaster={toaster} placement={placement} swipeDirection={swipeDirection} layout={layout}>
        {(toast) => (
          <Toast.Root>
            <Toast.Title>{toast.title}</Toast.Title>
            <Toast.Action onClick={() => undefined}>Undo</Toast.Action>
            <Toast.Close />
          </Toast.Root>
        )}
      </Toast.Region>,
    );
    return toaster;
  }

  it('tracks vertical swipe via layout offsets (no transform) and dismisses past threshold', async () => {
    const toaster = mountToast({ placement: 'bottom-end' });
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Saved' }));

    const title = screen.getByText('Saved');
    const item = title.closest('li') as HTMLLIElement;

    act(() => {
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: 100, clientY: 160 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(true);
    expect(item.style.getPropertyValue('--_swipe-y')).toBe('60px');
    expect(item.style.transform).toBe('');
    expect(Number(item.style.getPropertyValue('--_swipe-opacity'))).toBeLessThan(1);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: 100, clientY: 160 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(false);
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(false);
  });

  it('applies opposite-direction rubber-band damping and snaps back without dismissing', async () => {
    const toaster = mountToast({ placement: 'bottom-end' });
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Saved' }));

    const title = screen.getByText('Saved');
    const item = title.closest('li') as HTMLLIElement;

    act(() => {
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 2, clientX: 100, clientY: 200 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 2, clientX: 100, clientY: 80 }));
    });
    const y = parseFloat(item.style.getPropertyValue('--_swipe-y'));
    expect(y).toBeLessThan(0);
    expect(y).toBeGreaterThan(-24);
    expect(item.style.getPropertyValue('--_swipe-opacity')).toBe('1');

    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 2, clientX: 100, clientY: 80 }));
    });
    expect(item.style.getPropertyValue('--_swipe-y')).toBe('');
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(true);
  });

  it('supports horizontal swipeDirection="end" and respects swipeDirection="none"', async () => {
    const toaster = mountToast({ swipeDirection: 'end' });
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Archived' }));

    const title = screen.getByText('Archived');
    const item = title.closest('li') as HTMLLIElement;

    act(() => {
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 3, clientX: 50, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientX: 140, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, clientX: 140, clientY: 100 }));
    });
    expect(item.style.getPropertyValue('--_swipe-x')).not.toBe('');
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(false);

    cleanup();
    const disabledToaster = mountToast({ swipeDirection: 'none' });
    await flushHost();
    act(() => void disabledToaster.add({ id: 't2', title: 'Pinned' }));
    const pinned = screen.getByText('Pinned');
    act(() => {
      pinned.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 4, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 4, clientX: 100, clientY: 220 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 4, clientX: 100, clientY: 220 }));
    });
    expect(disabledToaster.getSnapshot().find((t) => t.id === 't2')?.open).toBe(true);
  });

  it('ignores drags starting on interactive controls inside the toast', async () => {
    const toaster = mountToast();
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Deleted' }));

    const action = screen.getByRole('button', { name: 'Undo' });
    const item = action.closest('li') as HTMLLIElement;

    act(() => {
      action.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 5, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 5, clientX: 100, clientY: 220 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(false);
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5, clientX: 100, clientY: 220 }));
    });
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(true);
  });

  it('does not expand a collapsed touch stack when swiping the front toast', async () => {
    const toaster = mountToast({ layout: 'stack' });
    await flushHost();
    act(() => {
      toaster.add({ id: 't1', title: 'First' });
      toaster.add({ id: 't2', title: 'Second' });
    });

    const front = screen.getByText('Second');
    const region = front.closest('section') as HTMLElement;

    act(() => {
      front.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 6, pointerType: 'touch', clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 6, pointerType: 'touch', clientX: 100, clientY: 120 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 6, pointerType: 'touch', clientX: 100, clientY: 120 }));
      front.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 1, pointerId: 6, pointerType: 'touch' }));
    });
    expect(region.hasAttribute('data-expanded')).toBe(false);
  });

  it('still suppresses a trailing click after a dismissing swipe sets open=false', async () => {
    const onCardClick = vi.fn();
    const toaster = createToaster({ duration: Infinity });
    render(
      <Toast.Region toaster={toaster} placement="bottom-end">
        {(toast) => (
          <Toast.Root onClick={onCardClick}>
            <Toast.Title>{toast.title}</Toast.Title>
          </Toast.Root>
        )}
      </Toast.Region>,
    );
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Dismissing' }));

    const title = screen.getByText('Dismissing');
    act(() => {
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 8, pointerType: 'touch', clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 8, pointerType: 'touch', clientX: 100, clientY: 220 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 8, pointerType: 'touch', clientX: 100, clientY: 220 }));
    });
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(false);
    // Trailing touch click after open flipped to false must still be swallowed.
    act(() => {
      title.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 1, pointerId: 8, pointerType: 'touch' }));
    });
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('disables opposite-direction overdrag under prefers-reduced-motion', async () => {
    setMatchMedia('(prefers-reduced-motion: reduce)', true);
    const toaster = mountToast({ placement: 'bottom-end' });
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Quiet' }));

    const title = screen.getByText('Quiet');
    const item = title.closest('li') as HTMLLIElement;

    act(() => {
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 7, clientX: 100, clientY: 200 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: 100, clientY: 100 }));
    });
    expect(parseFloat(item.style.getPropertyValue('--_swipe-y'))).toBe(0);
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: 100, clientY: 100 }));
    });
  });

  it('ignores cross-axis drags so page scrolling is not hijacked', async () => {
    const toaster = mountToast({ placement: 'bottom-end' });
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Scroll me' }));

    const title = screen.getByText('Scroll me');
    const item = title.closest('li') as HTMLLIElement;

    act(() => {
      title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 9, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 9, clientX: 140, clientY: 102 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 9, clientX: 140, clientY: 220 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, clientX: 140, clientY: 220 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(false);
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(true);
  });

  it('keeps tap-expand suppressed after a touch swipe held longer than 400ms, then allows a fresh tap', async () => {
    const toaster = mountToast({ layout: 'stack' });
    await flushHost();
    act(() => {
      toaster.add({ id: 't1', title: 'First' });
      toaster.add({ id: 't2', title: 'Second' });
    });

    const front = screen.getByText('Second');
    const region = front.closest('section') as HTMLElement;
    let now = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);

    try {
      act(() => {
        front.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 10, pointerType: 'touch', clientX: 100, clientY: 100 }));
        window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 10, pointerType: 'touch', clientX: 100, clientY: 118 }));
      });
      // Hold swipe for 600ms (> 400ms quiet window) before releasing.
      now = 1600;
      act(() => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 10, pointerType: 'touch', clientX: 100, clientY: 118 }));
        front.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 1, pointerId: 10, pointerType: 'touch' }));
      });
      expect(region.hasAttribute('data-expanded')).toBe(false);

      // A subsequent real tap within 400ms (even if the swipe produced no click) still expands.
      now = 1700;
      act(() => {
        front.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 11, pointerType: 'touch', clientX: 100, clientY: 100 }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11, pointerType: 'touch', clientX: 100, clientY: 100 }));
        front.dispatchEvent(new PointerEvent('click', { bubbles: true, detail: 1, pointerId: 11, pointerType: 'touch' }));
      });
      expect(region.hasAttribute('data-expanded')).toBe(true);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('zeroes stale flick velocity when held still >100ms before release', async () => {
    const toaster = mountToast({ placement: 'bottom-end' });
    await flushHost();
    act(() => void toaster.add({ id: 't1', title: 'Pause before drop' }));

    const title = screen.getByText('Pause before drop');
    const down = new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 12, clientX: 100, clientY: 100 });
    Object.defineProperty(down, 'timeStamp', { value: 100 });
    const move = new PointerEvent('pointermove', { bubbles: true, pointerId: 12, clientX: 100, clientY: 120 });
    Object.defineProperty(move, 'timeStamp', { value: 105 });
    const up = new PointerEvent('pointerup', { bubbles: true, pointerId: 12, clientX: 100, clientY: 120 });
    Object.defineProperty(up, 'timeStamp', { value: 260 });

    act(() => {
      title.dispatchEvent(down);
      window.dispatchEvent(move);
      window.dispatchEvent(up);
    });
    expect(toaster.getSnapshot().find((t) => t.id === 't1')?.open).toBe(true);
  });
});
