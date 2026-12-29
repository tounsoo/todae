import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type CSSProperties, type ReactElement } from 'react';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import * as api from '../index.js';
import { usePopover, type PopoverCloseReason, type UsePopoverOptions } from '../hooks/usePopover.js';
import { OptionList } from './OptionList.js';
import { Popover, type PopoverRootProps } from './Popover.js';
import type { PopoverWire } from '../overlay/popoverWire.js';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, 'Popover.tsx'), 'utf8');
const css = readFileSync(join(here, 'Popover.module.css'), 'utf8');

afterEach(cleanup);

function Harness({
  label = 'Open',
  children = 'Hello',
  ...options
}: UsePopoverOptions & { label?: string; children?: string }) {
  const popover = usePopover(options);
  return (
    <>
      <button type="button" {...popover.getTriggerProps()}>
        {label}
      </button>
      <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Menu">
        {children}
      </Popover.Root>
    </>
  );
}

describe('Popover exports', () => {
  it('exports the surface and hard-cuts Trigger and Content', () => {
    expect(api.Popover).toBe(Popover);
    expect(api.usePopover).toBeDefined();
    expect(Popover).not.toHaveProperty('Trigger');
    expect(Popover).not.toHaveProperty('Content');
    expectTypeOf<PopoverRootProps>().toHaveProperty('id');
    expectTypeOf<PopoverRootProps>().toHaveProperty('open');
    expectTypeOf<PopoverRootProps>().toHaveProperty('ref');
    expectTypeOf<PopoverRootProps>().toHaveProperty('style');
    expectTypeOf<PopoverRootProps>().not.toHaveProperty('onOpenChange');
    expectTypeOf<PopoverRootProps>().not.toHaveProperty('enabled');
    expectTypeOf<PopoverRootProps>().not.toHaveProperty('anchorRef');
    expectTypeOf<PopoverRootProps>().not.toHaveProperty('defaultOpen');
    expectTypeOf<PopoverCloseReason>().toEqualTypeOf<'escape' | 'outside' | 'trigger'>();
  });
});

describe('Popover', () => {
  it('calls showPopover when open and hidePopover only when open is false', () => {
    const show = vi.spyOn(HTMLElement.prototype, 'showPopover');
    const hide = vi.spyOn(HTMLElement.prototype, 'hidePopover');
    const onOpenChange = vi.fn();
    const { rerender } = render(<Harness open={false} onOpenChange={onOpenChange} />);
    expect(show).not.toHaveBeenCalled();
    rerender(<Harness open onOpenChange={onOpenChange} />);
    expect(show).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[popover="manual"]')?.hasAttribute('data-popover-open')).toBe(true);
    rerender(<Harness open={false} onOpenChange={onOpenChange} />);
    expect(hide).toHaveBeenCalledTimes(1);
    show.mockRestore();
    hide.mockRestore();
  });

  it('requests close on Escape and outside but hides only after open is false', () => {
    const hide = vi.spyOn(HTMLElement.prototype, 'hidePopover');
    const onOpenChange = vi.fn();
    render(<Harness open onOpenChange={onOpenChange} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false, 'escape');
    expect(hide).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(onOpenChange).toHaveBeenCalledWith(false, 'outside');
    expect(hide).not.toHaveBeenCalled();
    hide.mockRestore();
  });

  it('stays open on an Escape that cancels an IME composition in a field inside it', () => {
    const onOpenChange = vi.fn();
    render(<Harness open onOpenChange={onOpenChange} />);
    const field = document.createElement('input');
    screen.getByLabelText('Menu').append(field);
    fireEvent.keyDown(field, { key: 'Escape', isComposing: true });
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false, 'escape');
  });

  it('stays non-modal and does not write top or left', () => {
    const onOpenChange = vi.fn();
    render(<Harness open onOpenChange={onOpenChange} />);
    const content = screen.getByLabelText('Menu');
    expect(content.getAttribute('aria-modal')).toBeNull();
    expect(content.getAttribute('popover')).toBe('manual');
    expect(content.getAttribute('tabindex')).toBe('-1');
    expect(content.style.top).toBe('');
    expect(content.style.left).toBe('');
  });

  it('always mounts the surface', () => {
    render(<Harness open={false} />);
    expect(document.querySelector('[popover="manual"]')).not.toBeNull();
  });

  it('mounts what it holds on the first open and keeps it after it closes', () => {
    function Uncontrolled({ open }: { open: boolean }) {
      const popover = usePopover({ open, onOpenChange: () => {} });
      return (
        <>
          <button type="button" {...popover.getTriggerProps()}>
            Filters
          </button>
          <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Filters" arrows={false}>
            <input aria-label="Search" defaultValue="" />
          </Popover.Root>
        </>
      );
    }
    const { rerender } = render(<Uncontrolled open={false} />);
    const surface = screen.getByLabelText('Filters', { selector: '[popover]' });
    // Closed and never opened: the surface is there, so its id resolves, and it holds nothing.
    expect(document.getElementById(surface.id)).toBe(surface);
    expect(surface.childElementCount).toBe(0);
    rerender(<Uncontrolled open />);
    const search = screen.getByLabelText<HTMLInputElement>('Search');
    fireEvent.change(search, { target: { value: 'paid' } });
    rerender(<Uncontrolled open={false} />);
    // Kept while closed, so what was typed holds for the next open.
    expect(screen.getByLabelText<HTMLInputElement>('Search', { selector: 'input' }).value).toBe('paid');
    rerender(<Uncontrolled open />);
    expect(screen.getByLabelText<HTMLInputElement>('Search')).toBe(search);
  });

  it('anchors in CSS with the popover.offset gap, at the inline start', () => {
    expect(css).not.toMatch(/--todae-popover-offset:/);
    expect(css).toMatch(/top:\s*calc\(anchor\(bottom\) \+ var\(--todae-popover-offset\)\)/);
    // It flips by the flip-block tactic, which mirrors the slide margins too, not by a named try.
    expect(css).toMatch(/position-try-fallbacks:\s*flip-block,/);
    expect(css).not.toMatch(/@position-try --todae-popover-flip-block/);
    expect(css).not.toMatch(/\b(left|right):/);
    expect(css.match(/inset-inline-start:\s*anchor\(self-start\)/g)).toHaveLength(1);
  });

  it('owns the pointer on the popover box', () => {
    expect(css).toMatch(/position:\s*fixed/);
    expect(css).toMatch(/inset:\s*unset/);
    expect(css).toMatch(/pointer-events:\s*auto/);
  });

  it('does not click through to a control under the popover', () => {
    const under = vi.fn();
    const onChange = vi.fn();
    function Through() {
      const [open, setOpen] = useState(true);
      const popover = usePopover({ open, onOpenChange: setOpen });
      return (
        <div>
          <button type="button" onClick={under}>
            Under
          </button>
          <button type="button" {...popover.getTriggerProps()}>
            Open
          </button>
          <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Menu">
            <OptionList.Root
              value={null}
              onValueChange={(value) => {
                onChange(value);
                setOpen(false);
              }}
            >
              <OptionList.Option value="apple">Apple</OptionList.Option>
            </OptionList.Root>
          </Popover.Root>
        </div>
      );
    }
    render(<Through />);
    const option = screen.getByRole('option', { name: 'Apple' });
    fireEvent.pointerDown(option);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Menu').hasAttribute('data-popover-open')).toBe(true);
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith('apple');
    expect(under).not.toHaveBeenCalled();
  });

  it('does not own a machine and keeps CSS anchors plus no trigger chrome', () => {
    expect(source).not.toContain('../hooks/usePopover');
    expect(source).not.toContain('useControlledOpen');
    expect(source).not.toContain('useFocusRestore');
    expect(source).not.toContain('useInitialFocus');
    expect(source).not.toContain('useFocusTrap');
    expect(source).not.toContain('useInertOutside');
    expect(source).not.toContain('Popover.Trigger');
    expect(source).not.toContain('Popover.Content');
    const froms = [...source.matchAll(/from ['"]([^'"]+)['"]/g)].map((match) => match[1]);
    expect(new Set(froms)).toEqual(
      new Set(['react', '../overlay/usePopoverSync.js', '../overlay/popoverWire.js', './Popover.module.css', '../internal/props.js', '../internal/revealRing.js', '../internal/useOpenedOnce.js', '../internal/cx.js', '../overlay/surfaceContext.js', './scrollEdges.js']),
    );
    expect(css).not.toContain('.trigger');
    expect(css).toContain('anchor(');
    expectTypeOf<{
      id: string;
      open: boolean;
      ref: (node: HTMLElement | null) => void;
      style: CSSProperties;
      onPointerDown: () => void;
      onClick: () => void;
    }>().toMatchTypeOf<PopoverRootProps>();
    expectTypeOf<{ open: boolean; onOpenChange: () => void }>().not.toMatchTypeOf<PopoverRootProps>();
  });

  it('omits role unless set, and stays byte-identical aside from that', () => {
    function Bare() {
      const popover = usePopover({ open: true });
      return (
        <Popover.Root {...popover.getPopoverProps()} data-testid="bare">
          Hi
        </Popover.Root>
      );
    }
    render(<Bare />);
    const content = screen.getByTestId('bare');
    expect(content.hasAttribute('role')).toBe(false);
    expect(content.outerHTML).not.toMatch(/\srole=/);
    expect(content.getAttribute('aria-modal')).toBeNull();
    expect(content.getAttribute('popover')).toBe('manual');
    expect(content.getAttribute('tabindex')).toBe('-1');
  });

  it('requires an accessible name when role is dialog', () => {
    expectTypeOf<PopoverWire & { role: 'dialog' }>().not.toMatchTypeOf<PopoverRootProps>();
    expectTypeOf<PopoverWire & { role: 'dialog'; 'aria-label': string }>().toMatchTypeOf<PopoverRootProps>();
    expectTypeOf<PopoverWire & { role: 'dialog'; 'aria-labelledby': string }>().toMatchTypeOf<PopoverRootProps>();
    expectTypeOf<PopoverWire>().toMatchTypeOf<PopoverRootProps>();
  });

  it('takes no name without a role, since ARIA prohibits one there', () => {
    expectTypeOf<PopoverWire & { 'aria-label': string }>().not.toMatchTypeOf<PopoverRootProps>();
    expectTypeOf<PopoverWire & { 'aria-labelledby': string }>().not.toMatchTypeOf<PopoverRootProps>();
    // A plain JS caller can still pass one; the element drops it.
    const loose = { 'aria-label': 'Menu', 'aria-labelledby': 'x' } as unknown as Record<string, never>;
    function Unnamed() {
      const popover = usePopover({ defaultOpen: true });
      return (
        <Popover.Root {...popover.getPopoverProps()} {...loose} data-testid="unnamed">
          Hi
        </Popover.Root>
      );
    }
    render(<Unnamed />);
    const content = screen.getByTestId('unnamed');
    expect(content.hasAttribute('aria-label')).toBe(false);
    expect(content.hasAttribute('aria-labelledby')).toBe(false);
  });
});

describe('Popover closing with an exit fade', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function stubOpacityFade() {
    // The popover is drawn two frames after it shows; pass them at once.
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
      const style = real(el);
      return new Proxy(style, {
        get(target, prop) {
          if (prop === 'transitionDuration') return '0.15s';
          if (prop === 'transitionProperty') return 'opacity';
          if (prop === 'transitionDelay') return '0s';
          const value = Reflect.get(target, prop, target);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      }) as CSSStyleDeclaration;
    });
  }

  function Settings({ open }: { open: boolean }) {
    const popover = usePopover({ open, onOpenChange: () => undefined });
    return (
      <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Settings">
        <api.Drilldown.Root defaultValue={['settings']}>
          <api.Drilldown.Label data-testid="title" />
          <api.Drilldown.Viewport>
            <api.Drilldown.View value="settings" label="Settings">
              <api.Drilldown.Trigger value="account">Account</api.Drilldown.Trigger>
            </api.Drilldown.View>
            <api.Drilldown.View value="account" label="Account">
              <input aria-label="Email" />
            </api.Drilldown.View>
          </api.Drilldown.Viewport>
        </api.Drilldown.Root>
      </Popover.Root>
    );
  }

  function goToAccount(rerender: (ui: ReactElement) => void) {
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getByTestId('title').textContent).toBe('Account');
    rerender(<Settings open={false} />);
  }

  it('starts what it holds over once the fade ends', () => {
    vi.useFakeTimers();
    stubOpacityFade();
    const { rerender } = render(<Settings open />);
    goToAccount(rerender);
    act(() => vi.advanceTimersByTime(100));
    expect(screen.getByTestId('title').textContent).toBe('Account');
    act(() => vi.advanceTimersByTime(100));
    expect(screen.getByTestId('title').textContent).toBe('Settings');
  });

  it('keeps its place when it opens again inside the fade, as a Dialog does', () => {
    vi.useFakeTimers();
    stubOpacityFade();
    const { rerender } = render(<Settings open />);
    goToAccount(rerender);
    act(() => vi.advanceTimersByTime(50));
    rerender(<Settings open />);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByTestId('title').textContent).toBe('Account');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Email' }));
    rerender(<Settings open={false} />);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByTestId('title').textContent).toBe('Settings');
  });

  it('falls back to triggerRef on Escape close when opened from body, and guards closed display in CSS', async () => {
    expect(css).toMatch(/\.content:not\(:popover-open\):not\(\[data-popover-open\]\)\s*\{\s*display:\s*none !important;/);
    function Controlled() {
      const [open, setOpen] = useState(false);
      const popover = usePopover({ open, onOpenChange: setOpen });
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Hotkey
          </button>
          <button type="button" {...popover.getTriggerProps()}>
            Bell
          </button>
          <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Inbox">
            <button type="button">Inside</button>
          </Popover.Root>
        </>
      );
    }
    render(<Controlled />);
    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.click(screen.getByRole('button', { name: 'Hotkey' }));
    screen.getByRole('button', { name: 'Inside' }).focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bell' }));
  });
});
