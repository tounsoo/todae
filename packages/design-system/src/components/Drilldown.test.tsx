import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, Drilldown, StringsProvider, type DrilldownChangeReason, type DrilldownRootProps } from '../index.js';
import { resetWarnOnce } from '../internal/warnOnce.js';

afterEach(cleanup);

function Settings(props: Partial<DrilldownRootProps>) {
  return (
    <Drilldown.Root {...(props.value === undefined ? { defaultValue: ['settings'], ...props } : props)}>
      <Drilldown.Back />
      <h2>
        <Drilldown.Label data-testid="title" />
      </h2>
      <Drilldown.Viewport>
        <Drilldown.View value="settings" label="Settings">
          <Drilldown.Trigger value="account">Account</Drilldown.Trigger>
          <Drilldown.Trigger value="notifications">Notifications</Drilldown.Trigger>
        </Drilldown.View>
        <Drilldown.View value="account" label="Account">
          <Drilldown.Trigger value="email">Email</Drilldown.Trigger>
        </Drilldown.View>
        <Drilldown.View value="notifications" label="Notifications">
          <input aria-label="Digest" />
        </Drilldown.View>
        <Drilldown.View value="email" label="Email">
          <input aria-label="Address" />
        </Drilldown.View>
      </Drilldown.Viewport>
    </Drilldown.Root>
  );
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const group = (name: string) => screen.getByRole('group', { name });

describe('Drilldown', () => {
  it('shows the first view as a named group, with no Back', () => {
    render(<Settings />);
    expect(group('Settings')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Account' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
    expect(screen.getByTestId('title').textContent).toBe('Settings');
  });

  it('names a view by its label only', () => {
    render(
      <Drilldown.Root defaultValue={['a']}>
        <Drilldown.View value="a" label="Settings" aria-label="Other" />
      </Drilldown.Root>,
    );
    expect(group('Settings')).toBeTruthy();
  });

  it('pushes a view with a trigger and goes back, keeping lower views mounted but hidden', () => {
    const onValueChange = vi.fn();
    render(<Settings onValueChange={onValueChange} />);
    click('Account');
    expect(onValueChange).toHaveBeenLastCalledWith(['settings', 'account'], 'push');
    expect(screen.getByTestId('title').textContent).toBe('Account');
    const settings = document.querySelector<HTMLElement>('[role="group"][aria-label="Settings"]');
    expect(settings?.hidden).toBe(true);
    expect(group('Account').hidden).toBe(false);
    click('Back to Settings');
    expect(onValueChange).toHaveBeenLastCalledWith(['settings'], 'back');
    expect(document.querySelector('[role="group"][aria-label="Account"]')).toBeNull();
    expect(screen.getByTestId('title').textContent).toBe('Settings');
  });

  it('follows a controlled stack, including a jump several views deep', () => {
    function Controlled() {
      const [stack, setStack] = useState<readonly string[]>(['settings']);
      const [reasons, setReasons] = useState<DrilldownChangeReason[]>([]);
      return (
        <>
          <button type="button" onClick={() => setStack(['settings', 'account', 'email'])}>
            Deep link
          </button>
          <output>{reasons.join(',')}</output>
          <Settings
            value={stack}
            onValueChange={(next, reason) => {
              setReasons((r) => [...r, reason]);
              if (reason !== 'push') setStack(next);
            }}
          />
        </>
      );
    }
    render(<Controlled />);
    click('Account');
    // The product kept the stack, so nothing moved.
    expect(screen.getByTestId('title').textContent).toBe('Settings');
    expect(screen.getByRole('status').textContent).toBe('push');
    click('Deep link');
    expect(screen.getByTestId('title').textContent).toBe('Email');
    click('Back to Account');
    expect(screen.getByTestId('title').textContent).toBe('Account');
  });

  it('pushes from a trigger drawn on another element, after its own click handler, which can keep the view', () => {
    const onValueChange = vi.fn();
    render(
      <Drilldown.Root defaultValue={['list']} onValueChange={onValueChange}>
        <Drilldown.Viewport>
          <Drilldown.View value="list" label="List">
            <Drilldown.Trigger value="item" render={(props) => <a {...props} href="#item" />}>
              Item
            </Drilldown.Trigger>
            <Drilldown.Trigger value="locked" onClick={(event) => event.preventDefault()}>
              Locked
            </Drilldown.Trigger>
          </Drilldown.View>
          <Drilldown.View value="item" label="Item" />
          <Drilldown.View value="locked" label="Locked" />
        </Drilldown.Viewport>
      </Drilldown.Root>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Locked' }));
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Item' }));
    expect(onValueChange).toHaveBeenCalledWith(['list', 'item'], 'push');
  });

  it("names Back from its own text, aria-label, or the strings for the view below", () => {
    render(
      <StringsProvider strings={{ backTo: (label) => `${label}(으)로 돌아가기` }}>
        <Settings defaultValue={['settings', 'account']} />
      </StringsProvider>,
    );
    expect(screen.getByRole('button', { name: 'Settings(으)로 돌아가기' })).toBeTruthy();
    cleanup();
    render(
      <Drilldown.Root defaultValue={['a', 'b']}>
        <Drilldown.Back />
        <Drilldown.Viewport>
          <Drilldown.View value="a" label="" />
          <Drilldown.View value="b" label="B" />
        </Drilldown.Viewport>
      </Drilldown.Root>,
    );
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    cleanup();
    render(
      <Drilldown.Root defaultValue={['a', 'b']}>
        <Drilldown.Back>Done</Drilldown.Back>
        <Drilldown.Back aria-label="Up one level" />
        <Drilldown.View value="a" label="A" />
        <Drilldown.View value="b" label="B" />
      </Drilldown.Root>,
    );
    expect(screen.getByRole('button', { name: 'Done' }).hasAttribute('aria-label')).toBe(false);
    expect(screen.getByRole('button', { name: 'Up one level' })).toBeTruthy();
  });

  it('names Back from text its child renders later, after Back left at the first view and came back', async () => {
    let setText: (text: string) => void = () => undefined;
    function Later() {
      const [text, set] = useState('');
      setText = set;
      return <>{text}</>;
    }
    render(
      <Drilldown.Root defaultValue={['settings']}>
        <Drilldown.Back>
          <Later />
        </Drilldown.Back>
        <Drilldown.Viewport>
          <Drilldown.View value="settings" label="Settings">
            <Drilldown.Trigger value="account">Account</Drilldown.Trigger>
          </Drilldown.View>
          <Drilldown.View value="account" label="Account" />
        </Drilldown.Viewport>
      </Drilldown.Root>,
    );
    click('Account');
    expect(screen.getByRole('button', { name: 'Back to Settings' })).toBeTruthy();
    act(() => setText('Done'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Done' }).hasAttribute('aria-label')).toBe(false));
  });

  it('goes back on Escape outside a modal, unless escape is close or something else took the key', () => {
    const onValueChange = vi.fn();
    render(<Settings defaultValue={['settings', 'account', 'email']} onValueChange={onValueChange} />);
    const address = screen.getByRole('textbox', { name: 'Address' });
    fireEvent.keyDown(address, { key: 'Escape', isComposing: true });
    expect(onValueChange).not.toHaveBeenCalled();
    address.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    fireEvent.keyDown(address, { key: 'Escape' });
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.keyDown(address, { key: 'Escape' });
    expect(onValueChange).toHaveBeenLastCalledWith(['settings', 'account'], 'escape');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Back to Settings' }), { key: 'Escape' });
    expect(onValueChange).toHaveBeenLastCalledWith(['settings'], 'escape');
    onValueChange.mockClear();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Account' }), { key: 'Escape' });
    expect(onValueChange).not.toHaveBeenCalled();
    cleanup();
    render(<Settings defaultValue={['settings', 'account']} escape="close" onValueChange={onValueChange} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Email' }), { key: 'Escape' });
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('starts over at defaultValue when the Dialog around it closes, with reason reset, but keeps a controlled stack', () => {
    const onValueChange = vi.fn();
    function InDialog({ open, value }: { open: boolean; value?: readonly string[] }) {
      return (
        <Dialog.Root open={open} onOpenChange={() => undefined} aria-label="Settings dialog">
          <Settings value={value} onValueChange={onValueChange} />
        </Dialog.Root>
      );
    }
    const { rerender } = render(<InDialog open />);
    click('Account');
    expect(screen.getByTestId('title').textContent).toBe('Account');
    // jsdom has no exit motion to wait for, so the dialog leaves at once.
    vi.useFakeTimers();
    rerender(<InDialog open={false} />);
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    rerender(<InDialog open />);
    expect(screen.getByTestId('title').textContent).toBe('Settings');
    expect(onValueChange.mock.calls).toEqual([
      [['settings', 'account'], 'push'],
      [['settings'], 'reset'],
    ]);
    rerender(<InDialog open value={['settings', 'notifications']} />);
    vi.useFakeTimers();
    rerender(<InDialog open={false} value={['settings', 'notifications']} />);
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    rerender(<InDialog open value={['settings', 'notifications']} />);
    expect(screen.getByTestId('title').textContent).toBe('Notifications');
  });

  it('reports a reset only as the surface closes, not when defaultValue changes while it is closed', () => {
    const onValueChange = vi.fn();
    const closed = (defaultValue: readonly string[]) => (
      <Dialog.Root open={false} onOpenChange={() => undefined} aria-label="Settings dialog">
        <Settings defaultValue={defaultValue} onValueChange={onValueChange} />
      </Dialog.Root>
    );
    const { rerender } = render(closed(['settings']));
    rerender(closed(['settings', 'account']));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('logs an error for an empty stack, a value with no view, a value twice in the stack, and two views with one value', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const logged = () => error.mock.calls.map(([message]) => String(message));
    render(<Drilldown.Root defaultValue={[]} />);
    expect(logged()).toEqual([expect.stringContaining('the stack is empty')]);
    cleanup();
    error.mockClear();
    render(<Settings defaultValue={['settings', 'missing']} />);
    expect(logged()).toEqual([expect.stringContaining('no Drilldown.View with the value "missing"')]);
    cleanup();
    error.mockClear();
    render(<Settings value={['settings', 'account', 'settings']} />);
    expect(logged()).toEqual([expect.stringContaining('holds a value twice')]);
    cleanup();
    error.mockClear();
    render(
      <Drilldown.Root defaultValue={['a']}>
        <Drilldown.View value="a" label="A" />
        <Drilldown.View value="a" label="Also A" />
      </Drilldown.Root>,
    );
    expect(logged()).toEqual([expect.stringContaining('two Drilldown.Views have the value "a"')]);
    cleanup();
    error.mockClear();
    render(<Settings />);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("animates the viewport's height with the motion tokens' defaults when it can't read them, and logs once naming each", () => {
    resetWarnOnce();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const animate = vi.spyOn(Element.prototype, 'animate');
    render(<Settings />);
    click('Account');
    click('Back to Settings');
    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate).toHaveBeenLastCalledWith(expect.any(Array), expect.objectContaining({ duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }));
    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('--todae-drilldown-motion-duration'),
      expect.stringContaining('--todae-drilldown-motion-easing-enter'),
    ]);
    animate.mockRestore();
    warn.mockRestore();
  });

  it('throws when a part renders outside Drilldown.Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Drilldown.Label />)).toThrow('Drilldown.Label must render inside Drilldown.Root');
    vi.restoreAllMocks();
  });

  it('moves focus from a persistent trigger outside Drilldown.Viewport and returns focus to it on Back', () => {
    render(
      <Drilldown.Root defaultValue={['inbox']}>
        <Drilldown.Back />
        <Drilldown.Trigger value="prefs">Preferences</Drilldown.Trigger>
        <Drilldown.Viewport>
          <Drilldown.View value="inbox" label="Inbox">
            <button type="button">Row</button>
          </Drilldown.View>
          <Drilldown.View value="prefs" label="Preferences">
            <input aria-label="Digest" />
          </Drilldown.View>
        </Drilldown.Viewport>
      </Drilldown.Root>,
    );
    const prefs = screen.getByRole('button', { name: 'Preferences' });
    prefs.focus();
    fireEvent.click(prefs);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Digest' }));
    click('Back to Inbox');
    expect(document.activeElement).toBe(prefs);
  });

  it('snaps a controlled stack reset without sliding when its enclosing dialog closes', () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    function ControlledInDialog({ open, stack }: { open: boolean; stack: readonly string[] }) {
      return (
        <Dialog.Root open={open} onOpenChange={() => undefined} aria-label="Controlled drilldown">
          <Settings value={stack} onValueChange={() => undefined} />
        </Dialog.Root>
      );
    }
    const { rerender } = render(<ControlledInDialog open stack={['settings', 'account']} />);
    animate.mockClear();
    rerender(<ControlledInDialog open={false} stack={['settings']} />);
    expect(animate).not.toHaveBeenCalled();
    expect(screen.getByTestId('title').textContent).toBe('Settings');
    animate.mockRestore();
  });

  it('clears trigger memory on a controlled Drilldown when its enclosing dialog finishes closing', () => {
    vi.useFakeTimers();
    try {
      function ControlledInDialog({
        open,
        stack,
        onChange,
      }: {
        open: boolean;
        stack: readonly string[];
        onChange: (next: readonly string[]) => void;
      }) {
        return (
          <Dialog.Root open={open} onOpenChange={() => undefined} aria-label="Controlled memory">
            <Settings value={stack} onValueChange={onChange} />
          </Dialog.Root>
        );
      }
      let current: readonly string[] = ['settings'];
      const handleChange = (next: readonly string[]) => {
        current = next;
      };
      const { rerender } = render(<ControlledInDialog open stack={current} onChange={handleChange} />);
      const notificationsTrigger = screen.getByRole('button', { name: 'Notifications' });
      notificationsTrigger.focus();
      fireEvent.click(notificationsTrigger);
      rerender(<ControlledInDialog open stack={current} onChange={handleChange} />);
      rerender(<ControlledInDialog open={false} stack={current} onChange={handleChange} />);
      act(() => {
        vi.runAllTimers();
      });
      rerender(<ControlledInDialog open stack={current} onChange={handleChange} />);
      screen.getByRole('textbox', { name: 'Digest' }).focus();
      current = ['settings'];
      rerender(<ControlledInDialog open stack={current} onChange={handleChange} />);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Account' }));
    } finally {
      vi.useRealTimers();
    }
  });
});
