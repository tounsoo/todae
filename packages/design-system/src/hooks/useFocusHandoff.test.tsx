import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Activity, StrictMode, useRef, useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { useFocusHandoff } from './useFocusHandoff.js';

afterEach(cleanup);

function Decision({ keepTarget = true, focusOther = false }: { keepTarget?: boolean; focusOther?: boolean }) {
  const summary = useRef<HTMLButtonElement>(null);
  const handoff = useFocusHandoff<HTMLDivElement>({ to: summary });
  const [open, setOpen] = useState(true);
  return (
    <>
      {(open || keepTarget) && <button ref={summary}>Summary</button>}
      {!open && focusOther && <input aria-label="Other" autoFocus />}
      {open && (
        <div ref={handoff}>
          <button onClick={() => setOpen(false)}>Approve</button>
        </div>
      )}
      <button onClick={() => setOpen(false)}>Elsewhere</button>
    </>
  );
}

const flush = () => act(() => Promise.resolve());

it('moves focus to the target when the element unmounts holding focus', async () => {
  render(<Decision />);
  const approve = screen.getByRole('button', { name: 'Approve' });
  approve.focus();
  act(() => approve.click());
  await flush();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Summary' }));
});

it('leaves focus alone when the element unmounts without focus', async () => {
  render(<Decision />);
  const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
  elsewhere.focus();
  act(() => elsewhere.click());
  await flush();
  expect(document.activeElement).toBe(elsewhere);
});

it('keeps focus that moved elsewhere in the same commit', async () => {
  render(<Decision focusOther />);
  const approve = screen.getByRole('button', { name: 'Approve' });
  approve.focus();
  act(() => approve.click());
  await flush();
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Other' }));
});

it('does nothing when the target unmounts too', async () => {
  render(<Decision keepTarget={false} />);
  const approve = screen.getByRole('button', { name: 'Approve' });
  approve.focus();
  act(() => approve.click());
  await flush();
  expect(document.activeElement).toBe(document.body);
});

it('moves focus when another update removes the element while it holds focus', async () => {
  render(<Decision />);
  const approve = screen.getByRole('button', { name: 'Approve' });
  approve.focus();
  // A decision from elsewhere: the element goes without focus moving first.
  act(() => screen.getByRole('button', { name: 'Elsewhere' }).click());
  await flush();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Summary' }));
});

it('focuses a clicked control first, so a click that leaves focus on the body still hands it on', async () => {
  render(<Decision />);
  // A pointer click that doesn't focus the button, as in Safari and Firefox on macOS.
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }), { detail: 1 });
  await flush();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Summary' }));
});

it('focuses the clicked control, not a focusable wrapper around it', () => {
  function Wrapped() {
    const summary = useRef<HTMLButtonElement>(null);
    const handoff = useFocusHandoff<HTMLDivElement>({ to: summary });
    return (
      <>
        <button ref={summary}>Summary</button>
        <div ref={handoff}>
          <div tabIndex={-1} aria-label="Wrapper">
            <button>Approve</button>
          </div>
        </div>
      </>
    );
  }
  render(<Wrapped />);
  const approve = screen.getByRole('button', { name: 'Approve' });
  fireEvent.click(approve, { detail: 1 });
  expect(document.activeElement).toBe(approve);
  act(() => approve.focus());
  fireEvent.click(approve, { detail: 1 });
  expect(document.activeElement).toBe(approve);
});

it('leaves focus alone on a scripted click', async () => {
  render(
    <>
      <input aria-label="Composer" />
      <Decision />
    </>,
  );
  const composer = screen.getByRole('textbox', { name: 'Composer' });
  act(() => composer.focus());
  act(() => screen.getByRole('button', { name: 'Approve' }).click());
  await flush();
  expect(document.activeElement).toBe(composer);
});

it('hands focus on under StrictMode', async () => {
  render(
    <StrictMode>
      <Decision />
    </StrictMode>,
  );
  // A pointer click with no focus on the button, so the StrictMode-attached listener runs too.
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }), { detail: 1 });
  await flush();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Summary' }));
});

it('leaves focus alone when the element is hidden in an Activity rather than removed', async () => {
  function Hidden() {
    const to = useRef<HTMLButtonElement>(null);
    const handoff = useFocusHandoff({ to });
    const [visible, setVisible] = useState(true);
    return (
      <>
        <button ref={to}>Summary</button>
        <Activity mode={visible ? 'visible' : 'hidden'}>
          <div ref={handoff}>
            <button onClick={() => setVisible(false)}>Hide</button>
          </div>
        </Activity>
      </>
    );
  }
  render(<Hidden />);
  const hide = screen.getByRole('button', { name: 'Hide', hidden: true });
  hide.focus();
  act(() => hide.click());
  await flush();
  // The browser decides where focus goes; the hook only stays out of it.
  expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Summary' }));
});

it('uses the updated target ref when to switches in the same commit as unmount', async () => {
  function Queue() {
    const heading = useRef<HTMLHeadingElement>(null);
    const reset = useRef<HTMLButtonElement>(null);
    const [count, setCount] = useState(1);
    const handoff = useFocusHandoff<HTMLDivElement>({
      to: count === 0 ? reset : heading,
    });
    return (
      <>
        <h2 ref={heading} tabIndex={-1}>
          Heading
        </h2>
        {count === 0 ? (
          <button ref={reset}>Restore</button>
        ) : (
          <div key={count} ref={handoff}>
            <button onClick={() => setCount(0)}>Archive</button>
          </div>
        )}
      </>
    );
  }
  render(<Queue />);
  const archive = screen.getByRole('button', { name: 'Archive' });
  archive.focus();
  act(() => archive.click());
  await flush();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Restore' }));
});
