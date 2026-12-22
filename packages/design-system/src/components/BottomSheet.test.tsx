import { Profiler, memo } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi, expectTypeOf } from 'vitest';
import { heldModals } from '../overlay/modalStack.js';
import { BottomSheet, type BottomSheetRootProps, type SheetCloseReason } from './BottomSheet.js';

const innerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  if (innerHeight) Object.defineProperty(window, 'innerHeight', innerHeight);
  else Reflect.deleteProperty(window, 'innerHeight');
});

describe('BottomSheet', () => {
  it('follows controlled snap and grabber arrows', () => {
    const onOpenChange = vi.fn();
    const onSnapChange = vi.fn();
    const { rerender } = render(
      <BottomSheet.Root open onOpenChange={onOpenChange} snap="mid" onSnapChange={onSnapChange}>
        <BottomSheet.Title>Pick</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    expect(document.querySelector('[data-snap="mid"]')).not.toBeNull();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize sheet' }), { key: 'ArrowUp' });
    expect(onSnapChange).toHaveBeenCalledWith('full');
    rerender(
      <BottomSheet.Root open onOpenChange={onOpenChange} snap="full" onSnapChange={onSnapChange}>
        <BottomSheet.Title>Pick</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    expect(document.querySelector('[data-snap="full"]')).not.toBeNull();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize sheet' }), { key: 'ArrowDown' });
    expect(onSnapChange).toHaveBeenCalledWith('mid');
  });

  it('toggles between the two heights on a press of the grabber, and says which one it is at', () => {
    const onSnapChange = vi.fn();
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} onSnapChange={onSnapChange}>
        <BottomSheet.Title>Pick</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    const grabber = screen.getByRole('button', { name: 'Resize sheet' });
    expect(grabber.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(grabber);
    expect(onSnapChange).toHaveBeenLastCalledWith('full');
    expect(document.querySelector('[data-snap="full"]')).not.toBeNull();
    expect(grabber.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(grabber);
    expect(onSnapChange).toHaveBeenLastCalledWith('mid');
    expect(grabber.getAttribute('aria-expanded')).toBe('false');
  });

  it('reports a snap only when it changes', () => {
    const onSnapChange = vi.fn();
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} defaultSnap="full" onSnapChange={onSnapChange}>
        <BottomSheet.Title>Pick</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize sheet' }), { key: 'ArrowUp' });
    expect(onSnapChange).not.toHaveBeenCalled();
  });

  it('keeps a controlled snap with no onSnapChange where it is', () => {
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} snap="mid">
        <BottomSheet.Title>Pick</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resize sheet' }));
    expect(document.querySelector('[data-snap="mid"]')).not.toBeNull();
  });

  it('does not toggle the height when a drag from the grabber ends on it', async () => {
    const onSnapChange = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} onSnapChange={onSnapChange} dismissOnDrag={false}>
        <BottomSheet.Title>Pick</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    const grabber = screen.getByRole('button', { name: 'Resize sheet' });
    const drag = (pointerId: number, from: number, to: number) =>
      act(() => {
        grabber.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId, clientY: from }));
        window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, clientY: to }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, clientY: to }));
      });
    // A touch tap's click comes a task after the release.
    drag(8, 400, 200);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    act(() => fireEvent.click(grabber, { detail: 1 }));
    expect(onSnapChange.mock.calls).toEqual([['full']]);
    // A mouse clicks in the same task as the release.
    drag(9, 200, 400);
    act(() => fireEvent.click(grabber, { detail: 1 }));
    expect(onSnapChange.mock.calls).toEqual([['full'], ['mid']]);
    // The next press is a press of its own.
    act(() => {
      grabber.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 10, clientY: 200 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 10, clientY: 200 }));
      fireEvent.click(grabber, { detail: 1 });
    });
    expect(onSnapChange.mock.calls).toEqual([['full'], ['mid'], ['full']]);
    // Enter or Space right after a drag is the keyboard's own press.
    drag(11, 200, 400);
    act(() => fireEvent.click(grabber, { detail: 0 }));
    expect(onSnapChange.mock.calls).toEqual([['full'], ['mid'], ['full'], ['mid'], ['full']]);
  });

  it('shows the grabber as a mark, not a button, when there is one height', () => {
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} snapPoints={['full']}>
        <BottomSheet.Title>Full</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    expect(document.querySelector('[data-snap="full"]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Resize sheet' })).toBeNull();
    const handle = document.querySelector('[data-todae-sheet-drag-handle]');
    expect(handle!.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('grows height with the pointer while dragging mid toward full', () => {
    const onSnapChange = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} snap="mid" onSnapChange={onSnapChange}>
        <BottomSheet.Title>Resize</BottomSheet.Title>
        <BottomSheet.Body>list</BottomSheet.Body>
      </BottomSheet.Root>,
    );
    const sheet = document.querySelector('dialog') as HTMLElement;
    const handle = document.querySelector('[data-todae-sheet-drag-handle]');
    expect(sheet).not.toBeNull();
    expect(handle).not.toBeNull();
    handle!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 7, clientY: 400 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientY: 200 }));
    expect(sheet.hasAttribute('data-dragging')).toBe(true);
    expect(sheet.style.getPropertyValue('--_drag-height')).toBe('600px');
    expect(sheet.style.getPropertyValue('--_drag-y')).toBe('');
    expect(sheet.style.transform).toBe('');
    expect(onSnapChange).not.toHaveBeenCalled();
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientY: 200 }));
    expect(onSnapChange).toHaveBeenCalledWith('full');
  });

  it('rubber-bands above the highest snap point and below mid when dismissOnDrag is false', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(
      <BottomSheet.Root open onOpenChange={() => undefined} snapPoints={['mid']} dismissOnDrag={false}>
        <BottomSheet.Title>Pinned</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    const sheet = document.querySelector('dialog') as HTMLElement;
    const handle = document.querySelector('[data-todae-sheet-drag-handle]')!;

    // Pull upward 200px past mid (400px): damped smoothly below 436px.
    handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 20, clientY: 400 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 20, clientY: 200 }));
    const over = parseFloat(sheet.style.getPropertyValue('--_drag-height'));
    expect(over).toBeGreaterThan(400);
    expect(over).toBeLessThan(436);
    expect(sheet.style.getPropertyValue('--_scrim-progress')).toBe('1');
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 20, clientY: 200 }));

    // Pull downward 300px past mid when dismissOnDrag is false: resists instead of collapsing to 0, scrim stays 1.
    handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 21, clientY: 400 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 21, clientY: 700 }));
    const under = parseFloat(sheet.style.getPropertyValue('--_drag-height'));
    expect(under).toBeLessThan(400);
    expect(under).toBeGreaterThan(364);
    expect(sheet.style.getPropertyValue('--_scrim-progress')).toBe('1');
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 21, clientY: 700 }));
  });

  it('dismisses from a handle drag past the threshold', () => {
    const onOpenChange = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(
      <BottomSheet.Root open onOpenChange={onOpenChange}>
        <BottomSheet.Title>Drag</BottomSheet.Title>
        <BottomSheet.Body>list</BottomSheet.Body>
      </BottomSheet.Root>,
    );
    const handle = document.querySelector('[data-todae-sheet-drag-handle]');
    expect(handle).not.toBeNull();
    handle!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientY: 500 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientY: 500 }));
    expect(onOpenChange).toHaveBeenCalledWith(false, 'drag');
  });

  it('dismisses from a handle drag on a sheet that opens after mount', async () => {
    const onOpenChange = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    const sheet = (open: boolean) => (
      <BottomSheet.Root open={open} onOpenChange={onOpenChange}>
        <BottomSheet.Title>Drag</BottomSheet.Title>
        <BottomSheet.Body>list</BottomSheet.Body>
      </BottomSheet.Root>
    );
    const { rerender } = render(sheet(false));
    await act(async () => rerender(sheet(true)));
    const handle = document.querySelector('[data-todae-sheet-drag-handle]');
    expect(handle).not.toBeNull();
    handle!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientY: 500 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientY: 500 }));
    expect(onOpenChange).toHaveBeenCalledWith(false, 'drag');
  });

  it('dismisses from a slow drag all the way down', () => {
    // jsdom stamps events with Date.now().
    vi.useFakeTimers({ toFake: ['Date'] });
    const onOpenChange = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(
      <BottomSheet.Root open onOpenChange={onOpenChange}>
        <BottomSheet.Title>Drag</BottomSheet.Title>
        <BottomSheet.Body>list</BottomSheet.Body>
      </BottomSheet.Root>,
    );
    const sheet = document.querySelector('dialog') as HTMLElement;
    const handle = document.querySelector('[data-todae-sheet-drag-handle]');
    handle!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 3, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientY: 700 }));
    expect(sheet.style.getPropertyValue('--_drag-height')).toBe('0px');
    // Held at the bottom, so the release carries no speed.
    vi.setSystemTime(Date.now() + 150);
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientY: 700 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, clientY: 700 }));
    expect(onOpenChange).toHaveBeenCalledWith(false, 'drag');
  });

  function dragHandleDown(pointerId: number) {
    const handle = document.querySelector('[data-todae-sheet-drag-handle]');
    handle!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, clientY: 500 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, clientY: 500 }));
  }

  it.each([
    ['an owner that keeps it open', true],
    ['a read-only open', false],
  ])('shows the sheet at its snap height again after %s turns down a drag-dismiss', async (_, owned) => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    const onOpenChange = vi.fn();
    render(
      <BottomSheet.Root open onOpenChange={owned ? onOpenChange : undefined}>
        <BottomSheet.Title>Discard?</BottomSheet.Title>
        <BottomSheet.Body>draft</BottomSheet.Body>
      </BottomSheet.Root>,
    );
    const sheet = document.querySelector('dialog') as HTMLDialogElement;
    act(() => dragHandleDown(4));
    if (owned) expect(onOpenChange).toHaveBeenCalledWith(false, 'drag');
    await waitFor(() => expect(sheet.style.getPropertyValue('--_drag-height')).toBe(''));
    expect(sheet.style.getPropertyValue('--_scrim-progress')).toBe('');
    expect(sheet.hasAttribute('data-dragging')).toBe(false);
    expect(sheet.open).toBe(true);
    expect(sheet.hasAttribute('data-todae-exiting')).toBe(false);
  });

  it('exits from the dragged height after an accepted drag-dismiss', async () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(
      <BottomSheet.Root defaultOpen>
        <BottomSheet.Title>Drag</BottomSheet.Title>
        <BottomSheet.Body>list</BottomSheet.Body>
      </BottomSheet.Root>,
    );
    const sheet = document.querySelector('dialog') as HTMLDialogElement;
    act(() => dragHandleDown(5));
    expect(sheet.hasAttribute('data-todae-exiting')).toBe(true);
    const dragged = sheet.style.getPropertyValue('--_drag-height');
    expect(dragged).not.toBe('');
    // Past the frames where a turned-down dismiss lets go of it.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(sheet.style.getPropertyValue('--_drag-height')).toBe(dragged);
  });

  it('opens again at its snap height after a drag-dismiss exit is cut short', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    const sheet = (open: boolean) => (
      <BottomSheet.Root open={open} onOpenChange={() => undefined}>
        <BottomSheet.Title>Drag</BottomSheet.Title>
      </BottomSheet.Root>
    );
    const { rerender } = render(sheet(true));
    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    act(() => dragHandleDown(6));
    rerender(sheet(false));
    expect(dialog.hasAttribute('data-todae-exiting')).toBe(true);
    expect(dialog.style.getPropertyValue('--_drag-height')).not.toBe('');
    rerender(sheet(true));
    expect(dialog.hasAttribute('data-todae-exiting')).toBe(false);
    expect(dialog.style.getPropertyValue('--_drag-height')).toBe('');
  });

  it('does not drag from a scrolled body', () => {
    const onOpenChange = vi.fn();
    render(
      <BottomSheet.Root open onOpenChange={onOpenChange}>
        <BottomSheet.Title>List</BottomSheet.Title>
        <BottomSheet.Body>items</BottomSheet.Body>
      </BottomSheet.Root>,
    );
    const body = document.querySelector('dialog .todae_body') ?? document.querySelector('[class*="body"]');
    expect(body).toBeInstanceOf(HTMLElement);
    Object.defineProperty(body!, 'scrollTop', { configurable: true, value: 20 });
    fireEvent.pointerDown(body!, { button: 0, pointerId: 2, clientY: 80 });
    fireEvent.pointerMove(window, { pointerId: 2, clientY: 400 });
    fireEvent.pointerUp(window, { pointerId: 2, clientY: 400 });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('opens as a modal dialog and leaves the modal stack on unmount', () => {
    const { unmount } = render(
      <BottomSheet.Root open onOpenChange={() => undefined}>
        <BottomSheet.Title>Gone</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    const sheet = screen.getByRole('dialog');
    expect(sheet.tagName).toBe('DIALOG');
    expect((sheet as HTMLDialogElement).open).toBe(true);
    expect(sheet.getAttribute('closedby')).toBe('closerequest');
    expect(document.querySelector('[data-todae-portal]')).toBeNull();
    unmount();
    expect(heldModals()).not.toContain(sheet);
  });

  it('renders in place, so it inherits the theme from its parent', () => {
    render(
      <div data-testid="host">
        <BottomSheet.Root open onOpenChange={() => undefined} aria-label="s" />
      </div>,
    );
    expect(screen.getByTestId('host').contains(screen.getByRole('dialog'))).toBe(true);
  });

  it('turns the native close request off when dismissOnEscape is false', () => {
    const onOpenChange = vi.fn();
    render(<BottomSheet.Root open onOpenChange={onOpenChange} dismissOnEscape={false} aria-label="s" />);
    const sheet = screen.getByRole('dialog');
    expect(sheet.getAttribute('closedby')).toBe('none');
    const cancel = new Event('cancel', { cancelable: true });
    sheet.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('holds the cancel and asks the owner to close on Escape', () => {
    const onOpenChange = vi.fn();
    render(<BottomSheet.Root open onOpenChange={onOpenChange} aria-label="s" />);
    const cancel = new Event('cancel', { cancelable: true });
    screen.getByRole('dialog').dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(false, 'escape');
  });

  it('reports a close from outside Todae as native, and one right after a cancel as escape', () => {
    const onOpenChange = vi.fn();
    render(<BottomSheet.Root open onOpenChange={onOpenChange} aria-label="s" />);
    const sheet = screen.getByRole('dialog') as HTMLDialogElement;
    // Each close is its own event, so the owner's render after the first comes before the second.
    act(() => sheet.close());
    expect(onOpenChange).toHaveBeenLastCalledWith(false, 'native');
    sheet.showModal();
    act(() => {
      sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
      sheet.close();
    });
    expect(onOpenChange).toHaveBeenLastCalledWith(false, 'escape');
  });

  it('shows again after a native close while the owner keeps it open', () => {
    render(<BottomSheet.Root open onOpenChange={() => undefined} aria-label="s" />);
    const sheet = screen.getByRole('dialog') as HTMLDialogElement;
    act(() => sheet.close());
    expect(sheet.open).toBe(true);
    expect(sheet.getAttribute('aria-modal')).toBe('true');
  });

  it('ignores an Escape close the browser forced through when dismissOnEscape is false', () => {
    const onOpenChange = vi.fn();
    render(<BottomSheet.Root open onOpenChange={onOpenChange} dismissOnEscape={false} aria-label="s" />);
    const sheet = screen.getByRole('dialog') as HTMLDialogElement;
    sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
    act(() => sheet.close());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet.open).toBe(true);
  });

  it('binds its cancel and close listeners once, not on every render', () => {
    const add = vi.spyOn(HTMLDialogElement.prototype, 'addEventListener');
    const { rerender } = render(<BottomSheet.Root open onOpenChange={() => undefined} aria-label="s" />);
    const count = () => add.mock.calls.filter(([type]) => type === 'cancel').length;
    const first = count();
    rerender(<BottomSheet.Root open onOpenChange={() => undefined} dismissOnEscape={false} aria-label="s" />);
    expect(count()).toBe(first);
    add.mockRestore();
  });

  it('closes through the owner on a method="dialog" form submit and keeps the submitter value', () => {
    const onOpenChange = vi.fn();
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close');
    render(
      <BottomSheet.Root open onOpenChange={onOpenChange} aria-label="s">
        <BottomSheet.Body>
          <form method="dialog">
            <button value="later">Later</button>
            <button value="apply">Apply</button>
          </form>
        </BottomSheet.Body>
      </BottomSheet.Root>,
    );
    fireEvent.click(screen.getByText('Apply'));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, 'form');
    const sheet = screen.getByRole('dialog') as HTMLDialogElement;
    expect(sheet.returnValue).toBe('apply');
    expect(close).not.toHaveBeenCalled();
    close.mockRestore();
  });

  it('leaves a form submit alone when the form prevents it or is not method="dialog"', () => {
    const onOpenChange = vi.fn();
    render(
      <BottomSheet.Root open onOpenChange={onOpenChange} aria-label="s">
        <BottomSheet.Body>
          <form method="dialog" onSubmit={(event) => event.preventDefault()}>
            <button>Prevented</button>
          </form>
          <form onSubmit={(event) => event.preventDefault()}>
            <button>Plain</button>
          </form>
        </BottomSheet.Body>
      </BottomSheet.Root>,
    );
    fireEvent.click(screen.getByText('Prevented'));
    fireEvent.click(screen.getByText('Plain'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('ignores a backdrop tap before the enter motion starts', async () => {
    const onOpenChange = vi.fn();
    render(<BottomSheet.Root open onOpenChange={onOpenChange} aria-label="s" />);
    const sheet = screen.getByRole('dialog');
    // Still below the viewport, before the enter motion.
    sheet.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 800, width: 800, height: 400 });
    fireEvent.pointerDown(sheet, { clientX: 10, clientY: 900 });
    fireEvent.click(sheet, { clientX: 10, clientY: 900 });
    expect(onOpenChange).not.toHaveBeenCalled();
    await waitFor(() => expect(sheet.hasAttribute('data-entered')).toBe(true));
  });

  it('closes on a press and click on the backdrop, not on the sheet itself', async () => {
    const onOpenChange = vi.fn();
    const onClick = vi.fn();
    render(<BottomSheet.Root open onOpenChange={onOpenChange} onClick={onClick} aria-label="s" />);
    const sheet = screen.getByRole('dialog');
    sheet.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 400, width: 800, height: 400 });
    await waitFor(() => expect(sheet.hasAttribute('data-entered')).toBe(true));
    // On the sheet's own padding: the target is the dialog, but inside its box.
    fireEvent.pointerDown(sheet, { clientX: 10, clientY: 500 });
    fireEvent.click(sheet, { clientX: 10, clientY: 500 });
    expect(onOpenChange).not.toHaveBeenCalled();
    // A press that starts inside and ends on the backdrop is not a scrim click.
    fireEvent.pointerDown(sheet, { clientX: 10, clientY: 500 });
    fireEvent.click(sheet, { clientX: 10, clientY: 100 });
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(sheet, { clientX: 10, clientY: 100 });
    fireEvent.click(sheet, { clientX: 10, clientY: 100 });
    expect(onClick).toHaveBeenCalledTimes(3);
    expect(onOpenChange).toHaveBeenCalledWith(false, 'backdrop');
  });

  it('keeps the backdrop open when dismissOnBackdrop is false or the consumer prevents the click', async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <BottomSheet.Root open onOpenChange={onOpenChange} dismissOnBackdrop={false} aria-label="s" />,
    );
    const sheet = screen.getByRole('dialog');
    sheet.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 400, width: 800, height: 400 });
    await waitFor(() => expect(sheet.hasAttribute('data-entered')).toBe(true));
    fireEvent.pointerDown(sheet, { clientX: 10, clientY: 100 });
    fireEvent.click(sheet, { clientX: 10, clientY: 100 });
    rerender(
      <BottomSheet.Root open onOpenChange={onOpenChange} onClick={(event) => event.preventDefault()} aria-label="s" />,
    );
    fireEvent.pointerDown(sheet, { clientX: 10, clientY: 100 });
    fireEvent.click(sheet, { clientX: 10, clientY: 100 });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('leaves the modal stack when it unmounts, open or not', async () => {
    const { rerender, unmount } = render(<BottomSheet.Root open onOpenChange={() => undefined} aria-label="s" />);
    expect(heldModals()).toHaveLength(1);
    rerender(<BottomSheet.Root open={false} onOpenChange={() => undefined} aria-label="s" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(heldModals()).toHaveLength(0);
    rerender(<BottomSheet.Root open onOpenChange={() => undefined} aria-label="s" />);
    unmount();
    expect(heldModals()).toHaveLength(0);
  });

  it('stays mounted while exiting then unmounts after the exit timeout', async () => {
    const { rerender } = render(
      <BottomSheet.Root open onOpenChange={() => undefined}>
        <BottomSheet.Title>Share</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    rerender(
      <BottomSheet.Root open={false} onOpenChange={() => undefined}>
        <BottomSheet.Title>Share</BottomSheet.Title>
      </BottomSheet.Root>,
    );
    const sheet = document.querySelector('dialog') as HTMLElement;
    expect(sheet).not.toBeNull();
    expect(sheet.hasAttribute('data-todae-exiting')).toBe(true);
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 500 });
  });

  it('types snapPoints and close reasons', () => {
    expectTypeOf<NonNullable<BottomSheetRootProps['snapPoints']>>().toEqualTypeOf<readonly ('mid' | 'full')[]>();
    expectTypeOf<SheetCloseReason>().toEqualTypeOf<'escape' | 'backdrop' | 'drag' | 'close-button' | 'form' | 'native'>();
    expectTypeOf(['peek'] as const).not.toMatchTypeOf<NonNullable<BottomSheetRootProps['snapPoints']>>();
  });

  it('keeps its context stable across renders with the default snap points', () => {
    const onRender = vi.fn();
    const Parts = memo(function Parts() {
      return (
        <Profiler id="title" onRender={onRender}>
          <BottomSheet.Title>Pick</BottomSheet.Title>
        </Profiler>
      );
    });
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <BottomSheet.Root open onOpenChange={onOpenChange}>
        <Parts />
      </BottomSheet.Root>,
    );
    const before = onRender.mock.calls.length;
    rerender(
      <BottomSheet.Root open onOpenChange={onOpenChange}>
        <Parts />
      </BottomSheet.Root>,
    );
    expect(onRender.mock.calls.length).toBe(before);
  });
});

describe('BottomSheet uncontrolled and close vetoes', () => {
  it('closes an uncontrolled sheet on Escape right away, and waits for open when controlled', () => {
    const onOpenChange = vi.fn();
    const { unmount } = render(<BottomSheet.Root defaultOpen onOpenChange={onOpenChange} aria-label="s" />);
    let sheet = screen.getByRole('dialog');
    act(() => {
      sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(onOpenChange).toHaveBeenCalledWith(false, 'escape');
    expect(sheet.hasAttribute('data-todae-exiting')).toBe(true);
    unmount();
    render(<BottomSheet.Root open onOpenChange={() => undefined} aria-label="s" />);
    sheet = screen.getByRole('dialog');
    act(() => {
      sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    expect(sheet.hasAttribute('data-todae-exiting')).toBe(false);
  });

  it('opens from defaultOpen and closes itself from BottomSheet.Close', async () => {
    render(
      <BottomSheet.Root defaultOpen aria-label="Filters">
        <BottomSheet.Close>Done</BottomSheet.Close>
      </BottomSheet.Root>,
    );
    const sheet = screen.getByRole('dialog', { hidden: true }) as HTMLDialogElement;
    expect(sheet.open).toBe(true);
    fireEvent.click(screen.getByText('Done'));
    await waitFor(() => expect(sheet.open).toBe(false));
  });

  it('keeps the sheet open when BottomSheet.Close onClick calls preventDefault', () => {
    const onOpenChange = vi.fn();
    render(
      <BottomSheet.Root open onOpenChange={onOpenChange} aria-label="Filters">
        <BottomSheet.Close onClick={(event) => event.preventDefault()}>Done</BottomSheet.Close>
      </BottomSheet.Root>,
    );
    fireEvent.click(screen.getByText('Done'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

