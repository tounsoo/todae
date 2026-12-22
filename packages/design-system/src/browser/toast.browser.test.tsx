import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from '../components/BottomSheet.js';
import { Button } from '../components/Button.js';
import { Dialog } from '../components/Dialog.js';
import { Popover } from '../components/Popover.js';
import { Toast, type ToastLayout, type ToastPlacement } from '../components/Toast.js';
import { createToaster, type Toaster } from '../components/toaster.js';
import { useModalLayer } from '../hooks/useModalLayer.js';
import { usePopover } from '../hooks/usePopover.js';
import { heldModals } from '../overlay/modalStack.js';
import { HeldTip } from '../test/heldTip.js';
import { tipFor } from '../test/tipFor.js';

function Themed({ children }: { children: ReactNode }) {
  return (
    <div data-appearance="light" data-density="comfortable">
      {children}
    </div>
  );
}

function Region({ toaster, layout = 'list', limit }: { toaster: Toaster; layout?: ToastLayout; limit?: number }) {
  return (
    <Toast.Region toaster={toaster} layout={layout} limit={limit}>
      {(toast) => (
        <Toast.Root>
          <Toast.Title>{toast.title}</Toast.Title>
          <Toast.Action onClick={() => undefined}>Undo {String(toast.title)}</Toast.Action>
          <Toast.Close />
        </Toast.Root>
      )}
    </Toast.Region>
  );
}

/** The element a click at the middle of `el` lands on is `el` or inside it. */
function receivesPointer(el: Element): boolean {
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return Boolean(hit && el.contains(hit));
}

function canFocus(el: HTMLElement): boolean {
  el.focus();
  return document.activeElement === el;
}

function isPopoverShown(el: Element): boolean {
  return el.matches(':popover-open');
}

/**
 * The tip is shown and placed by its trigger. Behind a layer shown after it,
 * its anchor is unusable and it sits at the viewport's corner.
 */
async function expectTipByTrigger(trigger: HTMLElement): Promise<void> {
  await waitFor(() => {
    const tip = tipFor(trigger);
    if (!tip) throw new Error('No tip is anchored to the trigger');
    expect(tip.getAttribute('role')).toBe('tooltip');
    expect(isPopoverShown(tip)).toBe(true);
    const t = tip.getBoundingClientRect();
    const a = trigger.getBoundingClientRect();
    expect(t.right).toBeGreaterThan(a.left);
    expect(t.left).toBeLessThan(a.right);
    expect(Math.min(Math.abs(t.bottom - a.top), Math.abs(t.top - a.bottom))).toBeLessThan(16);
  });
}

/** A region whose toasts hold a button with a tip held open. */
function TipRegion({ toaster }: { toaster: Toaster }) {
  return (
    <Toast.Region toaster={toaster}>
      {(toast) => (
        <Toast.Root>
          <Toast.Title>{toast.title}</Toast.Title>
          <HeldTip label={`Tipped ${String(toast.title)}`} />
        </Toast.Root>
      )}
    </Toast.Region>
  );
}

function hostOf(el: Element): HTMLElement {
  return el.closest('[popover]') as HTMLElement;
}

/** A region whose toasts have one action, "Close it", that calls `onClose` and stays. */
function ClosingRegion({ toaster, onClose }: { toaster: Toaster; onClose: () => void }) {
  return (
    <Toast.Region toaster={toaster}>
      {(toast) => (
        <Toast.Root>
          <Toast.Title>{toast.title}</Toast.Title>
          <Toast.Action
            onClick={(event) => {
              event.preventDefault();
              onClose();
            }}
          >
            Close it
          </Toast.Action>
        </Toast.Root>
      )}
    </Toast.Region>
  );
}

/** Adds a toast inside the open `dialog`, focuses its action by keyboard and presses it. */
async function closeFromToast(toaster: Toaster, dialog: HTMLDialogElement): Promise<HTMLElement> {
  await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
  act(() => void toaster.add({ title: 'Saved' }));
  const action = await screen.findByRole('button', { name: 'Close it' });
  await waitFor(() => expect(dialog.contains(action)).toBe(true));
  await userEvent.keyboard('{F8}');
  await userEvent.tab();
  expect(document.activeElement).toBe(action);
  await userEvent.keyboard('{Enter}');
  return action;
}

function DialogPage({ toaster }: { toaster: Toaster }) {
  const [open, setOpen] = useState(false);
  return (
    <Themed>
      <Button.Root onClick={() => setOpen(true)}>Open</Button.Root>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Title>Edit</Dialog.Title>
        <Button.Root onClick={() => toaster.add({ title: 'Inside' })}>Notify</Button.Root>
      </Dialog.Root>
      <Region toaster={toaster} />
    </Themed>
  );
}

describe('Toast with a modal dialog', () => {
  it('moves a toast shown before the dialog above it, and back when it closes', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(<DialogPage toaster={toaster} />);
    act(() => void toaster.add({ title: 'Before' }));
    const undo = await screen.findByRole('button', { name: 'Undo Before' });
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));

    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    expect(hostOf(undo).matches(':popover-open')).toBe(true);
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    expect(canFocus(undo)).toBe(true);

    // Escape from the dialog's own content closes the dialog, not the toast.
    screen.getByRole('button', { name: 'Notify' }).focus();
    await userEvent.keyboard('{Escape}');
    // Through the exit motion the page is still inert, so the toast stays in
    // the dialog, usable, and does not fade with it.
    await waitFor(() => expect(dialog.hasAttribute('data-todae-exiting')).toBe(true));
    expect(dialog.contains(undo)).toBe(true);
    expect(receivesPointer(undo)).toBe(true);
    expect(getComputedStyle(undo.closest('li')!).opacity).toBe('1');
    await waitFor(() => expect(dialog.contains(undo)).toBe(false));
    expect(hostOf(undo).matches(':popover-open')).toBe(true);
    await waitFor(() => expect(dialog.open).toBe(false));
    expect(receivesPointer(undo)).toBe(true);
  });

  it('shows a toast added while the dialog is open above it and usable', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(<DialogPage toaster={toaster} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }));
    const undo = await screen.findByRole('button', { name: 'Undo Inside' });
    expect(dialog.contains(undo)).toBe(true);
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    await userEvent.click(undo);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo Inside' })).toBeNull());
    expect(dialog.open).toBe(true);
  });

  it('dismisses the focused toast on Escape without closing the dialog', async () => {
    const toaster = createToaster({ duration: Infinity });
    const onOpenChange = vi.fn();
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <Themed>
          <Dialog.Root
            open={open}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
          >
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Root>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    const dialog = screen.getByRole('dialog', { name: 'Edit' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Saved' }));
    const undo = await screen.findByRole('button', { name: 'Undo Saved' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    undo.focus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(toaster.getSnapshot()).toHaveLength(0));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });

  it('keeps keyboard focus on a toast whose action closes the dialog', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <Themed>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Root>
          <ClosingRegion toaster={toaster} onClose={() => setOpen(false)} />
        </Themed>
      );
    }
    render(<Page />);
    const dialog = screen.getByRole('dialog', { name: 'Edit' }) as HTMLDialogElement;
    const action = await closeFromToast(toaster, dialog);
    await waitFor(() => expect(dialog.open).toBe(false));
    await waitFor(() => expect(dialog.contains(action)).toBe(false));
    expect(document.activeElement).toBe(action);
  });

  it('keeps keyboard focus on a toast whose action closes a bottom sheet', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <Themed>
          <BottomSheet.Root open={open} onOpenChange={setOpen}>
            <BottomSheet.Title>Sheet</BottomSheet.Title>
          </BottomSheet.Root>
          <ClosingRegion toaster={toaster} onClose={() => setOpen(false)} />
        </Themed>
      );
    }
    render(<Page />);
    const sheet = screen.getByRole('dialog', { name: 'Sheet' }) as HTMLDialogElement;
    const action = await closeFromToast(toaster, sheet);
    await waitFor(() => expect(sheet.isConnected).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(action));
    expect(isPopoverShown(hostOf(action))).toBe(true);
  });

  it('keeps keyboard focus on a toast whose action unmounts a dialog of your own', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own({ onClose }: { onClose: () => void }) {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label="Own" onCancel={onClose}>
          Own
        </dialog>
      );
    }
    function Page() {
      const [open, setOpen] = useState(true);
      return (
        <Themed>
          {open && <Own onClose={() => setOpen(false)} />}
          <ClosingRegion toaster={toaster} onClose={() => setOpen(false)} />
        </Themed>
      );
    }
    render(<Page />);
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    const action = await closeFromToast(toaster, dialog);
    await waitFor(() => expect(dialog.isConnected).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(action));
    expect(isPopoverShown(hostOf(action))).toBe(true);
  });

  it('stays in a dialog of your own when React sets its text', async () => {
    const toaster = createToaster({ duration: Infinity });
    let setText: (text: string) => void = () => undefined;
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      const [text, set] = useState('One');
      setText = set;
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label="Own">
          {text}
        </dialog>
      );
    }
    render(
      <Themed>
        <Own />
        <Region toaster={toaster} />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Kept' }));
    const undo = await screen.findByRole('button', { name: 'Undo Kept' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    act(() => setText('Two'));
    expect(dialog.textContent).toContain('Two');
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    expect(isPopoverShown(hostOf(undo))).toBe(true);
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    act(() => dialog.close());
  });

  it('sends focus to a dialog with nothing tabbable left on Escape from the region', async () => {
    const toaster = createToaster({ duration: Infinity });
    let setShown: (shown: boolean) => void = () => undefined;
    function Page() {
      // The control focus came from leaves while focus is in the toasts.
      const [shown, set] = useState(true);
      setShown = set;
      return (
        <Themed>
          <Dialog.Root open onOpenChange={() => undefined}>
            <Dialog.Title>Read only</Dialog.Title>
            {shown && <Button.Root>Once</Button.Root>}
          </Dialog.Root>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    const dialog = screen.getByRole('dialog', { name: 'Read only' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Note' }));
    const undo = await screen.findByRole('button', { name: 'Undo Note' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    screen.getByRole('button', { name: 'Once' }).focus();
    await userEvent.keyboard('{F8}');
    expect(document.activeElement).toBe(screen.getByRole('region'));
    act(() => setShown(false));
    await userEvent.keyboard('{Escape}');
    expect(document.activeElement).toBe(dialog);
  });

  it('follows a modal <dialog> of your own through useModalLayer', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      const [open, setOpen] = useState(false);
      useModalLayer(ref, open);
      return (
        <Themed>
          <button
            type="button"
            onClick={() => {
              ref.current?.showModal();
              setOpen(true);
            }}
          >
            Show own
          </button>
          <dialog ref={ref} aria-label="Own" onClose={() => setOpen(false)}>
            <button type="button" onClick={() => ref.current?.close()}>
              Done
            </button>
          </dialog>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Own />);
    act(() => void toaster.add({ title: 'Mine' }));
    const undo = await screen.findByRole('button', { name: 'Undo Mine' });
    await userEvent.click(screen.getByRole('button', { name: 'Show own' }));
    const dialog = screen.getByRole('dialog', { name: 'Own' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(dialog.contains(undo)).toBe(false));
    expect(receivesPointer(undo)).toBe(true);
  });

  it('keeps toasts inside a dialog of your own until it closes after open turns false', async () => {
    const toaster = createToaster({ duration: Infinity });
    // As on the useModalLayer page: close() runs in an effect after open turns false.
    function Own({ open }: { open: boolean }) {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, open);
      useEffect(() => {
        if (open) ref.current?.showModal();
        else ref.current?.close();
      }, [open]);
      return (
        <dialog ref={ref} aria-label="Own">
          <p>Own</p>
        </dialog>
      );
    }
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <Themed>
          <Button.Root onClick={() => setOpen(true)}>Open own</Button.Root>
          <Own open={open} />
          <ClosingRegion toaster={toaster} onClose={() => setOpen(false)} />
        </Themed>
      );
    }
    render(<Page />);
    const opener = screen.getByRole('button', { name: 'Open own' });
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    const action = await closeFromToast(toaster, dialog);
    await waitFor(() => expect(dialog.open).toBe(false));
    await waitFor(() => expect(dialog.contains(action)).toBe(false));
    // close() returns focus to the opener, as natively, not to the page.
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('stays in front of a dialog of your own that is shown again', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label="Own">
          <p>Own</p>
        </dialog>
      );
    }
    render(
      <Themed>
        <Own />
        <Region toaster={toaster} />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Front' }));
    const undo = await screen.findByRole('button', { name: 'Undo Front' });
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    // Shown again in one task: the stack sees one change, the top layer two.
    dialog.close();
    dialog.showModal();
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    act(() => dialog.close());
  });

  it('shows the toasts in front only once when a modal behind them closes', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own({ name }: { name: string }) {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label={name}>
          <p>{name}</p>
        </dialog>
      );
    }
    render(
      <Themed>
        <Own name="Back" />
        <Own name="Front" />
        <Region toaster={toaster} />
      </Themed>,
    );
    const back = screen.getByRole('dialog', { name: 'Back', hidden: true }) as HTMLDialogElement;
    const front = screen.getByRole('dialog', { name: 'Front' }) as HTMLDialogElement;
    await waitFor(() => expect(front.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Kept' }));
    const undo = await screen.findByRole('button', { name: 'Undo Kept' });
    await waitFor(() => expect(front.contains(undo)).toBe(true));
    const toggles = vi.fn();
    hostOf(undo).addEventListener('beforetoggle', toggles);
    back.close();
    await waitFor(() => expect(heldModals()).toEqual([front]));
    // Nothing went in front of the toasts, so they are not hidden and shown again.
    expect(toggles).not.toHaveBeenCalled();
    expect(receivesPointer(undo)).toBe(true);
    act(() => front.close());
  });

  it('gives a dialog of your own shown again its own focus, not a toast\'s', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label="Own">
          <p>Nothing to focus</p>
        </dialog>
      );
    }
    render(
      <Themed>
        <Own />
        <Region toaster={toaster} />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Kept' }));
    const undo = await screen.findByRole('button', { name: 'Undo Kept' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    // In one task, so the toasts are still inside when showModal() looks for
    // something to focus.
    dialog.close();
    dialog.showModal();
    await waitFor(() => expect(document.activeElement).toBe(dialog));
    act(() => dialog.close());
  });

  it.each(['dialog', 'element around it'])(
    'brings the toasts back when code takes the %s of your own out of the document',
    async (which) => {
      const toaster = createToaster({ duration: Infinity });
      function Own() {
        const ref = useRef<HTMLDialogElement>(null);
        useModalLayer(ref, true);
        useEffect(() => ref.current?.showModal(), []);
        return (
          <div data-testid="around">
            <dialog ref={ref} aria-label="Own">
              <p>Own</p>
            </dialog>
          </div>
        );
      }
      render(
        <Themed>
          <Own />
          <Region toaster={toaster} />
        </Themed>,
      );
      const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
      await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
      act(() => void toaster.add({ title: 'Back' }));
      const undo = await screen.findByRole('button', { name: 'Undo Back' });
      await waitFor(() => expect(dialog.contains(undo)).toBe(true));
      undo.focus();
      // Without close(), so the stack still holds it.
      (which === 'dialog' ? dialog : screen.getByTestId('around')).remove();
      await waitFor(() => expect(undo.isConnected).toBe(true));
      expect(isPopoverShown(hostOf(undo))).toBe(true);
      expect(document.activeElement).toBe(undo);
      await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    },
  );

  it('stays in the modal shown last when one shown before it joins late', async () => {
    const toaster = createToaster({ duration: Infinity });
    let setOwnOpen: (open: boolean) => void = () => undefined;
    let setDialogOpen: (open: boolean) => void = () => undefined;
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      const [open, set] = useState(false);
      setOwnOpen = set;
      useModalLayer(ref, open);
      return (
        <dialog ref={ref} aria-label="Own">
          <p>Own</p>
        </dialog>
      );
    }
    function Page() {
      const [open, set] = useState(false);
      setDialogOpen = set;
      return (
        <Themed>
          <Own />
          <Dialog.Root open={open} onOpenChange={set}>
            <Dialog.Title>Later</Dialog.Title>
          </Dialog.Root>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    const own = document.querySelector<HTMLDialogElement>('dialog[aria-label="Own"]')!;
    // Shown before its open turns true, so it is not in the stack yet.
    act(() => own.showModal());
    act(() => setDialogOpen(true));
    const later = screen.getByRole('dialog', { name: 'Later' }) as HTMLDialogElement;
    await waitFor(() => expect(later.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Kept' }));
    const undo = await screen.findByRole('button', { name: 'Undo Kept' });
    await waitFor(() => expect(later.contains(undo)).toBe(true));
    act(() => setOwnOpen(true));
    expect(later.contains(undo)).toBe(true);
    expect(receivesPointer(undo)).toBe(true);
    act(() => setDialogOpen(false));
    await waitFor(() => expect(later.open).toBe(false));
    act(() => own.close());
  });

  it('brings the toasts back when code moves their dialog of your own, then removes it', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <div data-testid="around">
          <dialog ref={ref} aria-label="Own">
            <p>Own</p>
          </dialog>
        </div>
      );
    }
    render(
      <Themed>
        <Own />
        <Region toaster={toaster} />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Back' }));
    const undo = await screen.findByRole('button', { name: 'Undo Back' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    const elsewhere = document.createElement('div');
    document.body.append(elsewhere);
    const around = screen.getByTestId('around');
    elsewhere.append(around);
    // A task later, so the move and the removal are seen apart.
    await new Promise((resolve) => setTimeout(resolve));
    around.remove();
    await waitFor(() => expect(undo.isConnected).toBe(true));
    expect(isPopoverShown(hostOf(undo))).toBe(true);
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    elsewhere.remove();
  });

  it('leaves what it watches alone when the page around the dialog changes', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      useEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label="Own">
          <p>Own</p>
        </dialog>
      );
    }
    render(
      <Themed>
        <Own />
        <Region toaster={toaster} />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Kept' }));
    const undo = await screen.findByRole('button', { name: 'Undo Kept' });
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    try {
      const other = document.createElement('div');
      document.body.append(other);
      other.remove();
      await new Promise((resolve) => setTimeout(resolve));
      expect(observe).not.toHaveBeenCalled();
    } finally {
      observe.mockRestore();
    }
    act(() => dialog.close());
  });

  it('keeps the dialog\'s own focus to return to, not a toast\'s', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      // Ignores closes it did not ask for, so a script's close() shows it again.
      const [open, setOpen] = useState(true);
      return (
        <Themed>
          <Dialog.Root open={open} onOpenChange={(next, reason) => reason !== 'native' && setOpen(next)}>
            <Dialog.Title>Edit</Dialog.Title>
            <Button.Root onClick={() => toaster.add({ title: 'Inside' })}>Notify</Button.Root>
          </Dialog.Root>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    const dialog = screen.getByRole('dialog', { name: 'Edit' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    const notify = screen.getByRole('button', { name: 'Notify' });
    await userEvent.click(notify);
    const undo = await screen.findByRole('button', { name: 'Undo Inside' });
    undo.focus();
    dialog.close();
    await waitFor(() => expect(dialog.open).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(notify));
  });

  it('gives a dialog with nothing tabbable its own focus, not a toast\'s', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <Themed>
          <Button.Root onClick={() => setOpen(true)}>Open</Button.Root>
          <Dialog.Root open={open} onOpenChange={setOpen} aria-label="Working">
            Saving your changes.
          </Dialog.Root>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    act(() => void toaster.add({ title: 'Earlier' }));
    const undo = await screen.findByRole('button', { name: 'Undo Earlier' });
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog', { name: 'Working' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.contains(undo)).toBe(true));
    expect(document.activeElement).not.toBe(undo);
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('stays inert under a modal that is not in the stack', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <dialog aria-label="Raw" data-testid="raw" />
        <Region toaster={toaster} />
      </Themed>,
    );
    act(() => void toaster.add({ title: 'Raw' }));
    const undo = await screen.findByRole('button', { name: 'Undo Raw' });
    (screen.getByTestId('raw') as HTMLDialogElement).showModal();
    act(() => void toaster.add({ title: 'Later' }));
    await screen.findByRole('button', { name: 'Undo Later' });
    // Painted on top as the newest popover, yet outside the modal, so inert.
    expect(canFocus(undo)).toBe(false);
    // The hotkey can't reach it either, so the key stays the page's.
    const key = new KeyboardEvent('keydown', { key: 'F8', code: 'F8', bubbles: true, cancelable: true });
    screen.getByTestId('raw').dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
    (screen.getByTestId('raw') as HTMLDialogElement).close();
  });
});

describe('Toast in the top layer', () => {
  it('shows a new toast in front of a popover opened before it', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      const [open, setOpen] = useState(false);
      const popover = usePopover({ open, onOpenChange: (next) => setOpen(next) });
      return (
        <Themed>
          <Button.Root {...popover.getTriggerProps()}>More</Button.Root>
          <Popover.Root
            {...popover.getPopoverProps()}
            aria-label="Panel"
            role="dialog"
            style={{ position: 'fixed', inset: 'auto 0 0 auto', margin: 0, width: 600, height: 400 }}
          >
            Panel
          </Popover.Root>
          <Region toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    const panel = screen.getByRole('dialog', { name: 'Panel' });
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(true));
    act(() => void toaster.add({ title: 'Over' }));
    const undo = await screen.findByRole('button', { name: 'Undo Over' });
    await waitFor(() => expect(receivesPointer(undo)).toBe(true));
    expect(panel.matches(':popover-open')).toBe(true);
  });

  it('shows a toast out of the queue in front of a popover opened while it waited', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      const [open, setOpen] = useState(false);
      const popover = usePopover({ open, onOpenChange: (next) => setOpen(next) });
      return (
        <Themed>
          <Button.Root {...popover.getTriggerProps()}>More</Button.Root>
          <Popover.Root
            {...popover.getPopoverProps()}
            aria-label="Panel"
            role="dialog"
            style={{ position: 'fixed', inset: 'auto 0 0 auto', margin: 0, width: 600, height: 400 }}
          >
            Panel
          </Popover.Root>
          <Region toaster={toaster} limit={1} />
        </Themed>
      );
    }
    render(<Page />);
    act(() => {
      toaster.add({ id: 'a', title: 'First' });
      toaster.add({ title: 'Queued' });
    });
    await screen.findByRole('button', { name: 'Undo First' });
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    const panel = screen.getByRole('dialog', { name: 'Panel' });
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(true));
    act(() => toaster.dismiss('a'));
    const queued = await screen.findByRole('button', { name: 'Undo Queued' });
    await waitFor(() => expect(receivesPointer(queued)).toBe(true));
  });

  it('keeps timing toasts after the focused one is dismissed', async () => {
    const toaster = createToaster({ duration: 400 });
    render(
      <Themed>
        <Region toaster={toaster} layout="stack" />
      </Themed>,
    );
    act(() => void toaster.add({ title: 'Kept', duration: Infinity }));
    const close = await screen.findByRole('button', { name: 'Dismiss' });
    close.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(toaster.getSnapshot()).toHaveLength(0));
    const region = screen.getByRole('region', { name: 'Notifications' });
    expect(region.hasAttribute('data-expanded')).toBe(false);
    act(() => void toaster.add({ title: 'Timed' }));
    await screen.findByRole('button', { name: 'Undo Timed' });
    await waitFor(() => expect(toaster.getSnapshot()).toHaveLength(0), { timeout: 2000 });
  });

  it('shows a close button\'s text whole, beside the title', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Toast.Region toaster={toaster}>
          {(toast) => (
            <Toast.Root>
              <Toast.Title>{toast.title}</Toast.Title>
              <Toast.Close>×</Toast.Close>
            </Toast.Root>
          )}
        </Toast.Region>
      </Themed>,
    );
    act(() => void toaster.add({ title: 'Saved' }));
    const close = await screen.findByRole('button', { name: 'Dismiss' });
    // The negative margin into the padding must not cap the button below its content.
    const label = screen.getByText('×');
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    expect(close.getBoundingClientRect().left).toBeGreaterThanOrEqual(screen.getByText('Saved').getBoundingClientRect().right);
  });

  it('keeps the gap between listed toasts inside the region', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Region toaster={toaster} />
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Upper' });
      toaster.add({ title: 'Lower' });
    });
    await screen.findByRole('button', { name: 'Undo Upper' });
    const [newer, older] = [...document.querySelectorAll('ol > li')].map((item) => item.getBoundingClientRect());
    // Bottom placement: the older toast sits above the newer one.
    const y = (older!.bottom + newer!.top) / 2;
    expect(newer!.top - older!.bottom).toBeGreaterThan(0);
    const hit = document.elementFromPoint(newer!.left + newer!.width / 2, y);
    expect(screen.getByRole('region').contains(hit)).toBe(true);
    // Nothing past the farthest toast covers the page.
    const above = document.elementFromPoint(older!.left + older!.width / 2, older!.top - 2);
    expect(screen.getByRole('region').contains(above)).toBe(false);
  });

  it('keeps timing the others after a mouse click dismisses one', async () => {
    const toaster = createToaster({ duration: 400 });
    render(
      <Themed>
        <button type="button">Away</button>
        <Region toaster={toaster} />
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Stays', duration: 600 });
      toaster.add({ title: 'Goes', duration: Infinity });
    });
    await screen.findByRole('button', { name: 'Undo Goes' });
    const goes = screen.getByText('Goes', { selector: 'p' }).closest('li')!;
    await userEvent.click(goes.querySelector('button[aria-label="Dismiss"]')!);
    await userEvent.hover(screen.getByRole('button', { name: 'Away' }));
    await waitFor(() => expect(toaster.getSnapshot()).toHaveLength(0), { timeout: 3000 });
  });

  it('keeps timing after a click on a toast\'s text once the pointer leaves', async () => {
    const toaster = createToaster({ duration: 400 });
    render(
      <Themed>
        <button type="button">Away</button>
        <Region toaster={toaster} />
      </Themed>,
    );
    act(() => void toaster.add({ title: 'Read me', duration: 1500 }));
    await userEvent.click(await screen.findByText('Read me', { selector: 'p' }));
    await userEvent.hover(screen.getByRole('button', { name: 'Away' }));
    await waitFor(() => expect(toaster.getSnapshot()).toHaveLength(0), { timeout: 3000 });
  });

  it('keeps timing after the toast under a resting pointer is removed', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Region toaster={toaster} />
      </Themed>,
    );
    let goes = '';
    act(() => {
      goes = toaster.add({ title: 'Goes' });
      toaster.add({ title: 'Stays', duration: 400 });
    });
    // The older toast sits furthest from the corner, so nothing slides under
    // the pointer once it is gone.
    await userEvent.hover(await screen.findByText('Goes', { selector: 'p' }));
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(toaster.getSnapshot()).toHaveLength(2);
    act(() => toaster.remove(goes));
    await waitFor(() => expect(toaster.getSnapshot()).toHaveLength(0), { timeout: 3000 });
  });

  it('keeps focus in the toasts while a new one shows, without visiting the page', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <button type="button">Before</button>
        <Region toaster={toaster} />
      </Themed>,
    );
    const before = screen.getByRole('button', { name: 'Before' });
    before.focus();
    // Shown while Before has focus, which hiding the popover would go back to.
    act(() => void toaster.add({ title: 'One' }));
    await screen.findByRole('button', { name: 'Undo One' });
    await userEvent.keyboard('{F8}');
    await userEvent.tab();
    const undo = screen.getByRole('button', { name: 'Undo One' });
    expect(document.activeElement).toBe(undo);
    const visits = vi.fn();
    before.addEventListener('focus', visits);
    act(() => void toaster.add({ title: 'Two' }));
    await screen.findByRole('button', { name: 'Undo Two' });
    expect(visits).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(undo);
    // Still knows where focus came from: Escape dismisses One, focus stays
    // in the region for Two, and Escape there goes back.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('region')));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(before));
  });

  it('keeps an open tooltip inside a toast in front, by its trigger, when a new toast shows', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Toast.Region toaster={toaster}>
          {(toast) => (
            <Toast.Root>
              <Toast.Title>{toast.title}</Toast.Title>
              <Button.Root aria-label={`Archive ${String(toast.title)}`}>
                <Button.Icon>+</Button.Icon>
              </Button.Root>
            </Toast.Root>
          )}
        </Toast.Region>
      </Themed>,
    );
    act(() => void toaster.add({ title: 'One' }));
    const archive = await screen.findByRole('button', { name: 'Archive One' });
    await userEvent.keyboard('{F8}');
    await userEvent.tab();
    expect(document.activeElement).toBe(archive);
    await expectTipByTrigger(archive);
    act(() => void toaster.add({ title: 'Two' }));
    await screen.findByRole('button', { name: 'Archive Two' });
    await expectTipByTrigger(archive);
  });
});

/** The parts of the Toast.Root in a stack item, past any held tip. */
function parts(item: HTMLElement): Element[] {
  return [...item.querySelector('[data-tone]')!.children].filter((el) => !el.hasAttribute('popover'));
}

/** The distinct opacities of the parts of the Toast.Root in a stack item. */
function opacities(item: HTMLElement): string[] {
  return [...new Set(parts(item).map((el) => getComputedStyle(el).opacity))];
}

describe.each(['bottom-end', 'top-end'] as const)('Stacked toasts placed %s', (placement) => {
  it('show each toast behind the newest by toast.peek a step, whatever their heights', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <div data-testid="peek" style={{ blockSize: 'var(--todae-toast-peek)' }} />
        <Toast.Region toaster={toaster} layout="stack" placement={placement}>
          {(toast) => (
            <Toast.Root>
              <Toast.Title>{toast.title}</Toast.Title>
              <Toast.Description>{toast.description}</Toast.Description>
            </Toast.Root>
          )}
        </Toast.Region>
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Back', description: 'A longer description that wraps onto a second line and a third line in the toast.' });
      toaster.add({ title: 'Middle', description: 'Short' });
      toaster.add({ title: 'Front', description: 'A description that wraps onto a second line in the toast.' });
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const items = () => [...region.querySelectorAll('ol > li')] as HTMLElement[];
    await waitFor(() => expect(items()).toHaveLength(3));
    const probe = screen.getByTestId('peek');
    const peek = probe.getBoundingClientRect().height;
    expect(peek).toBeGreaterThan(0);
    // Off the toasts, so the stack stays collapsed.
    await userEvent.hover(probe);
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
    // The toast's own edge that peeks out, where its item clips it: the top
    // one at the bottom, the bottom one at the top.
    const edge = (item: HTMLElement) => {
      const clip = item.getBoundingClientRect();
      const card = item.firstElementChild!.getBoundingClientRect();
      return placement.startsWith('bottom') ? -Math.max(clip.top, card.top) : Math.min(clip.bottom, card.bottom);
    };
    await waitFor(() => {
      const [front, ...rest] = items().map(edge);
      rest.forEach((value, i) => expect(value - front!).toBeCloseTo((i + 1) * peek, 0));
    });
  });

  it('shows only the card of each toast behind the newest until the stack spreads', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <StackRegion toaster={toaster} placement={placement} />
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Back' });
      toaster.add({ title: 'Front' });
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const items = () => [...region.querySelectorAll('ol > li')] as HTMLElement[];
    await waitFor(() => expect(items()).toHaveLength(2));
    await userEvent.unhover(region);
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
    const [front, back] = items();
    expect(parts(back!).length).toBeGreaterThan(1);
    await waitFor(() => expect(opacities(back!)).toEqual(['0']));
    expect(opacities(front!)).toEqual(['1']);
    // Hidden, still in reach of the keyboard.
    const backClose = screen.getAllByRole('button', { name: 'Dismiss' })[1]!;
    expect(back!.contains(backClose)).toBe(true);
    expect(canFocus(backClose)).toBe(true);

    await userEvent.hover(screen.getByRole('button', { name: 'Tipped Front' }));
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(true));
    expect(opacities(back!)).toEqual(['1']);
    await waitFor(() => expect(receivesPointer(backClose)).toBe(true));
  });

  it('spreads on a tap so the toast behind the newest can be used, until a press outside', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <StackRegion toaster={toaster} placement={placement} />
      </Themed>,
    );
    act(() => {
      toaster.add({ id: 'back', title: 'Back' });
      toaster.add({ title: 'Front' });
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const items = () => [...region.querySelectorAll('ol > li')] as HTMLElement[];
    await waitFor(() => expect(items()).toHaveLength(2));
    await userEvent.unhover(region);
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
    await waitFor(() => expect(region.getAnimations({ subtree: true })).toHaveLength(0));
    const [front, back] = items();
    const backClose = screen.getAllByRole('button', { name: 'Dismiss' })[1]!;
    // A point in the strip the back toast peeks out by, over its Close where
    // the strip is the back toast's top edge.
    const f = front!.getBoundingClientRect();
    const b = back!.getBoundingClientRect();
    const c = backClose.getBoundingClientRect();
    const x = c.left + c.width / 2;
    const y = placement.startsWith('bottom') ? (Math.max(b.top, c.top) + f.top) / 2 : (f.bottom + b.bottom) / 2;
    const at = () => document.elementFromPoint(x, y)!;
    expect(back!.contains(at())).toBe(true);
    // A finger, as a browser sends it: each event at what is under it then.
    const touch = (type: string) =>
      act(
        () =>
          void at().dispatchEvent(
            new PointerEvent(type, {
              pointerType: 'touch',
              buttons: type === 'pointerup' || type === 'pointerout' ? 0 : 1,
              bubbles: true,
              composed: true,
            }),
          ),
      );
    touch('pointerover');
    touch('pointerdown');
    touch('pointerup');
    touch('pointerout');
    act(() => void at().dispatchEvent(new PointerEvent('click', { pointerType: 'touch', detail: 1, bubbles: true, composed: true })));
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(true));
    expect(toaster.getSnapshot().find((toast) => toast.id === 'back')?.open).toBe(true);
    await waitFor(() => expect(receivesPointer(backClose)).toBe(true));
    act(() => void document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', buttons: 1, bubbles: true })));
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
  });

  it('lets the pointer through the parts of a toast behind the newest where it peeks out', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <div data-appearance="light" data-density="compact">
        <Toast.Region toaster={toaster} layout="stack" placement={placement}>
          {(toast) => (
            <Toast.Root>
              <Toast.Title>{toast.title}</Toast.Title>
              <Toast.Close />
            </Toast.Root>
          )}
        </Toast.Region>
      </div>,
    );
    act(() => {
      toaster.add({ title: 'Back' });
      toaster.add({ title: 'Front' });
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const items = () => [...region.querySelectorAll('ol > li')] as HTMLElement[];
    await waitFor(() => expect(items()).toHaveLength(2));
    await userEvent.unhover(region);
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
    // Settled, not still moving in from a spread left by a pointer over it.
    await waitFor(() => expect(region.getAnimations({ subtree: true })).toHaveLength(0));
    const [front, back] = items();
    // A part of the back toast inside the strip that peeks out from behind
    // the front one, and a point on it there: its Close at the bottom, where
    // the strip is its top edge, and its title at the top.
    const { part, x, y } = await waitFor(() => {
      const f = front!.getBoundingClientRect();
      const b = back!.getBoundingClientRect();
      for (const part of parts(back!)) {
        const c = part.getBoundingClientRect();
        const [top, bottom] = placement.startsWith('bottom')
          ? [Math.max(b.top, c.top), Math.min(f.top, c.bottom)]
          : [Math.max(f.bottom, c.top), Math.min(b.bottom, c.bottom)];
        if (bottom - top > 1) return { part, x: c.left + Math.min(c.width / 2, 8), y: (top + bottom) / 2 };
      }
      throw new Error('No part of the back toast is inside the strip');
    });
    const hit = document.elementFromPoint(x, y);
    expect(hit && back!.contains(hit)).toBe(true);
    expect(part.contains(hit)).toBe(false);
  });

  it('shows the parts of the toast behind the newest while the newest leaves', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <StackRegion toaster={toaster} placement={placement} />
      </Themed>,
    );
    let front = '';
    act(() => {
      toaster.add({ title: 'Back' });
      toaster.add({ title: 'Middle' });
      front = toaster.add({ title: 'Front' });
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const items = () => [...region.querySelectorAll('ol > li')] as HTMLElement[];
    await waitFor(() => expect(items()).toHaveLength(3));
    await userEvent.unhover(region);
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
    act(() => toaster.dismiss(front));
    const [leaving, middle, back] = items();
    expect(leaving!.hasAttribute('data-todae-exiting')).toBe(true);
    expect(opacities(middle!)).toEqual(['1']);
    expect(opacities(back!)).toEqual(['0']);
  });

  it('hides the parts of a toast behind the newest, not the toast, when the render wraps it', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Toast.Region toaster={toaster} layout="stack" placement={placement}>
          {(toast) => (
            <div>
              <Toast.Root>
                <Toast.Title>{toast.title}</Toast.Title>
                <Toast.Close />
              </Toast.Root>
            </div>
          )}
        </Toast.Region>
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Back' });
      toaster.add({ title: 'Front' });
    });
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const items = () => [...region.querySelectorAll('ol > li')] as HTMLElement[];
    await waitFor(() => expect(items()).toHaveLength(2));
    await userEvent.unhover(region);
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(false));
    const back = items()[1]!;
    const root = back.querySelector('[data-tone]')!;
    expect(getComputedStyle(root).opacity).toBe('1');
    await waitFor(() => expect(new Set([...root.children].map((el) => getComputedStyle(el).opacity))).toEqual(new Set(['0'])));
  });

  it('measures the front toast by its layout box, not a transform on it', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Toast.Region toaster={toaster} layout="stack" placement={placement}>
          {(toast) => (
            <Toast.Root style={{ transform: 'scale(0.5)' }}>
              <Toast.Title>{toast.title}</Toast.Title>
            </Toast.Root>
          )}
        </Toast.Region>
      </Themed>,
    );
    act(() => void toaster.add({ title: 'Front' }));
    const region = await screen.findByRole('region', { name: 'Notifications' });
    const list = region.querySelector('ol')!;
    await waitFor(() => expect(list.querySelector('li')).not.toBeNull());
    const root = list.querySelector('li')!.firstElementChild as HTMLElement;
    await waitFor(() => expect(list.style.getPropertyValue('--toast-front-height')).toBe(`${root.offsetHeight}px`));
  });
});

describe('Tooltip in a layer shown again', () => {
  it('keeps a held tip in a toast by its trigger while a Dialog opens and closes', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <Themed>
          <Button.Root onClick={() => setOpen(true)}>Open</Button.Root>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Title>Edit</Dialog.Title>
            <Button.Root onClick={() => setOpen(false)}>Done</Button.Root>
          </Dialog.Root>
          <TipRegion toaster={toaster} />
        </Themed>
      );
    }
    render(<Page />);
    act(() => void toaster.add({ title: 'Kept' }));
    const trigger = await screen.findByRole('button', { name: 'Tipped Kept' });
    await expectTipByTrigger(trigger);

    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = (await screen.findByRole('dialog', { name: 'Edit' })) as HTMLDialogElement;
    await waitFor(() => expect(dialog.contains(trigger)).toBe(true));
    await expectTipByTrigger(trigger);

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(dialog.open).toBe(false));
    await waitFor(() => expect(dialog.contains(trigger)).toBe(false));
    await expectTipByTrigger(trigger);
  });

  it('keeps held tips in a toast and in a dialog of your own by their triggers when it is shown again', async () => {
    const toaster = createToaster({ duration: Infinity });
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      const [tip, setTip] = useState(false);
      useModalLayer(ref, true);
      useEffect(() => {
        ref.current?.showModal();
        // Opens once the dialog shows, as a tip does on hover or focus.
        setTip(true);
      }, []);
      return (
        <dialog ref={ref} aria-label="Own">
          <HeldTip label="In dialog" open={tip} />
        </dialog>
      );
    }
    render(
      <Themed>
        <Own />
        <TipRegion toaster={toaster} />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    act(() => void toaster.add({ title: 'Front' }));
    const inToast = await screen.findByRole('button', { name: 'Tipped Front' });
    await waitFor(() => expect(dialog.contains(inToast)).toBe(true));
    const inDialog = screen.getByRole('button', { name: 'In dialog' });
    await expectTipByTrigger(inToast);
    await expectTipByTrigger(inDialog);
    // Shown again in one task: the stack sees one change, the top layer two.
    dialog.close();
    dialog.showModal();
    await waitFor(() => expect(receivesPointer(inToast)).toBe(true));
    await expectTipByTrigger(inToast);
    await expectTipByTrigger(inDialog);
    act(() => dialog.close());
  });

  it('puts a tip already open when a dialog of your own first opens in front of it', async () => {
    function Own() {
      const ref = useRef<HTMLDialogElement>(null);
      useModalLayer(ref, true);
      // Before useModalLayer has the element, as on the first commit.
      useLayoutEffect(() => ref.current?.showModal(), []);
      return (
        <dialog ref={ref} aria-label="Own first">
          <HeldTip label="Open before the dialog" />
        </dialog>
      );
    }
    render(
      <Themed>
        <Own />
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Own first' }) as HTMLDialogElement;
    await waitFor(() => expect(heldModals()).toContain(dialog));
    const trigger = screen.getByRole('button', { name: 'Open before the dialog' });
    await expectTipByTrigger(trigger);
    const tip = tipFor(trigger)!;
    tip.style.pointerEvents = 'auto';
    await waitFor(() => expect(receivesPointer(tip)).toBe(true));
    act(() => dialog.close());
  });

  it('puts a tip already open when its Dialog first opens in front of the Dialog, by its trigger', async () => {
    render(
      <Themed>
        <Dialog.Root open onOpenChange={() => undefined}>
          <Dialog.Title>First</Dialog.Title>
          <HeldTip label="Open from the start" />
        </Dialog.Root>
      </Themed>,
    );
    const dialog = screen.getByRole('dialog', { name: 'First' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    const trigger = screen.getByRole('button', { name: 'Open from the start' });
    await expectTipByTrigger(trigger);
    // A tip takes no pointer; let it, to see what is in front at its middle.
    const tip = tipFor(trigger)!;
    tip.style.pointerEvents = 'auto';
    expect(receivesPointer(tip)).toBe(true);
  });

  it('keeps a held tip in a Dialog by its trigger when the Dialog shows itself again after a native close', async () => {
    function Page() {
      const [tip, setTip] = useState(false);
      // Opens once the dialog shows, as a tip does on hover or focus.
      useEffect(() => setTip(true), []);
      return (
        <Themed>
          {/* Kept open: a native close shows it again. */}
          <Dialog.Root open onOpenChange={() => undefined}>
            <Dialog.Title>Kept</Dialog.Title>
            <HeldTip label="Inside" open={tip} />
          </Dialog.Root>
        </Themed>
      );
    }
    render(<Page />);
    const dialog = screen.getByRole('dialog', { name: 'Kept' }) as HTMLDialogElement;
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    const trigger = screen.getByRole('button', { name: 'Inside' });
    await expectTipByTrigger(trigger);
    const tip = tipFor(trigger)!;
    const shows = vi.spyOn(tip, 'showPopover');
    act(() => dialog.close());
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    await expectTipByTrigger(trigger);
    // Shown in front of the dialog once, not again for the same show.
    expect(shows).toHaveBeenCalledTimes(1);
  });
});

/**
 * The tip that describes `trigger` is shown just above it, centered over it,
 * once the toasts have stopped moving, so a check mid-motion can't pass.
 */
async function expectTipAbove(trigger: HTMLElement): Promise<void> {
  await waitFor(() => expect(document.getAnimations()).toHaveLength(0));
  await waitFor(() => {
    const tip = tipFor(trigger);
    if (!tip) throw new Error('No tip is anchored to the trigger');
    expect(isPopoverShown(tip)).toBe(true);
    const t = tip.getBoundingClientRect();
    const a = trigger.getBoundingClientRect();
    expect(a.top - t.bottom).toBeGreaterThanOrEqual(0);
    expect(a.top - t.bottom).toBeLessThan(8);
    expect(Math.abs((t.left + t.right) / 2 - (a.left + a.right) / 2)).toBeLessThan(2);
  });
}

/** A stacked region whose toasts each hold a close button and, on the toast titled `tipped`, a button with a tip held open. */
function StackRegion({ toaster, placement, tipped }: { toaster: Toaster; placement: ToastPlacement; tipped?: string }) {
  return (
    <Toast.Region toaster={toaster} layout="stack" placement={placement}>
      {(toast) => (
        <Toast.Root>
          <Toast.Title>{toast.title}</Toast.Title>
          <HeldTip label={`Tipped ${String(toast.title)}`} open={toast.title === tipped} />
          <Toast.Close>
            <Button.Icon>×</Button.Icon>
          </Toast.Close>
        </Toast.Root>
      )}
    </Toast.Region>
  );
}

describe.each(['bottom-end', 'top-end'] as const)('Tooltip on a stacked toast placed %s', (placement) => {
  const items = () => [...document.querySelectorAll('ol > li')] as HTMLElement[];

  it('hides a held tip on a toast behind the newest while collapsed, and draws it by its trigger once spread', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <StackRegion toaster={toaster} placement={placement} tipped="Back" />
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Back' });
      toaster.add({ title: 'Middle' });
      toaster.add({ title: 'Front' });
    });
    const trigger = await screen.findByRole('button', { name: 'Tipped Back' });
    await waitFor(() => expect(items()).toHaveLength(3));
    const region = screen.getByRole('region', { name: 'Notifications' });
    // Two behind the newest, peeking out from it, where the stack moves it most.
    expect(items()[2]!.contains(trigger)).toBe(true);
    expect(region.hasAttribute('data-expanded')).toBe(false);
    // Its tip would paint over the newest toast, which covers its trigger.
    const tip = tipFor(trigger)!;
    expect(isPopoverShown(tip)).toBe(true);
    expect(getComputedStyle(tip).visibility).toBe('hidden');

    await userEvent.hover(screen.getByRole('button', { name: 'Tipped Front' }));
    await waitFor(() => expect(region.hasAttribute('data-expanded')).toBe(true));
    await waitFor(() => {
      const [front, , back] = items().map((item) => item.getBoundingClientRect());
      // Spread: apart, not overlapping.
      expect(back!.bottom <= front!.top + 1 || back!.top >= front!.bottom - 1).toBe(true);
    });
    expect(getComputedStyle(tip).visibility).toBe('visible');
    await expectTipAbove(trigger);
  });

  it("draws Toast.Close's tip on a toast behind the newest by its trigger when focused", async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <StackRegion toaster={toaster} placement={placement} />
      </Themed>,
    );
    act(() => {
      toaster.add({ title: 'Back' });
      toaster.add({ title: 'Middle' });
      toaster.add({ title: 'Front' });
    });
    await screen.findByRole('button', { name: 'Tipped Back' });
    await waitFor(() => expect(items()).toHaveLength(3));
    const close = items()[2]!.querySelector<HTMLElement>('button[aria-label="Dismiss"]')!;
    await userEvent.keyboard('{F8}');
    for (let i = 0; i < 12 && document.activeElement !== close; i++) await userEvent.tab();
    expect(document.activeElement).toBe(close);
    await expectTipAbove(close);
  });
});

describe('Toast swipe-to-dismiss', () => {
  function drag(target: Element, points: Array<[number, number]>, pointerId = 7) {
    const [x0, y0] = points[0]!;
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId, button: 0, clientX: x0, clientY: y0 }));
    for (const [x, y] of points.slice(1)) {
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, button: 0, clientX: x, clientY: y }));
    }
    const [xn, yn] = points[points.length - 1]!;
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, button: 0, clientX: xn, clientY: yn }));
  }

  it('moves by layout without CSS transforms while swiping, snaps back on a short drag, and dismisses past threshold', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <Themed>
        <Toast.Region toaster={toaster}>
          {(toast) => (
            <Toast.Root>
              <Toast.Title>{toast.title}</Toast.Title>
            </Toast.Root>
          )}
        </Toast.Region>
      </Themed>,
    );
    act(() => void toaster.add({ title: 'Swipeable' }));
    const title = await screen.findByText('Swipeable');
    const item = title.closest('li') as HTMLLIElement;
    const card = item.firstElementChild as HTMLElement;
    const before = item.getBoundingClientRect();

    // Drag down slightly (20px, well short of dismiss threshold):
    // moves by layout (no transform) and marks data-swiping.
    act(() => {
      card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, button: 0, clientX: 100, clientY: 120 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(true);
    expect(getComputedStyle(item).transform).toBe('none');
    expect(item.getBoundingClientRect().top).toBeGreaterThan(before.top + 15);

    // Hold still past the 100ms velocity window, then release short of threshold:
    // snaps back without dismissing.
    await new Promise((resolve) => setTimeout(resolve, 120));
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, button: 0, clientX: 100, clientY: 120 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, button: 0, clientX: 100, clientY: 120 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(false);
    expect(toaster.getSnapshot()[0]?.open).toBe(true);

    // Drag past threshold: dismisses the toast.
    act(() => {
      drag(card, [
        [100, 100],
        [100, 210],
      ]);
    });
    await waitFor(() => expect(toaster.getSnapshot()[0]?.open ?? false).toBe(false));
  });

  it('follows RTL inline-end swipe direction without transforms', async () => {
    const toaster = createToaster({ duration: Infinity });
    render(
      <div dir="rtl">
        <Themed>
          <Toast.Region toaster={toaster} swipeDirection="end">
            {(toast) => (
              <Toast.Root>
                <Toast.Title>{toast.title}</Toast.Title>
              </Toast.Root>
            )}
          </Toast.Region>
        </Themed>
      </div>,
    );
    act(() => void toaster.add({ title: 'RTL swipe' }));
    const title = await screen.findByText('RTL swipe');
    const item = title.closest('li') as HTMLLIElement;
    const card = item.firstElementChild as HTMLElement;
    const before = item.getBoundingClientRect();

    // In RTL, inline-end is physical left (-dx).
    act(() => {
      card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2, button: 0, clientX: 200, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 2, button: 0, clientX: 170, clientY: 100 }));
    });
    expect(item.hasAttribute('data-swiping')).toBe(true);
    expect(getComputedStyle(item).transform).toBe('none');
    expect(item.getBoundingClientRect().left).toBeLessThan(before.left - 20);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 2, button: 0, clientX: 90, clientY: 100 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 2, button: 0, clientX: 90, clientY: 100 }));
    });
    await waitFor(() => expect(toaster.getSnapshot()[0]?.open ?? false).toBe(false));
  });
});
