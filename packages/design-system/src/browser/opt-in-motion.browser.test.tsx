import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { server, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Button } from '../components/Button.js';
import { Calendar } from '../components/Calendar.js';
import { Contents } from '../components/Contents.js';
import { ErrorMessage } from '../components/ErrorMessage.js';
import { Field } from '../components/Field.js';
import { Fieldset } from '../components/Fieldset.js';
import { Form } from '../components/Form.js';
import { Mention } from '../components/Mention.js';
import { Menu } from '../components/Menu.js';
import { Nav } from '../components/Nav.js';
import { OptionList } from '../components/OptionList.js';
import { Popover } from '../components/Popover.js';
import { RadioGroup } from '../components/Radio.js';
import { Skeleton } from '../components/Skeleton.js';
import { Splitter } from '../components/Splitter.js';
import { Steps, type StepsStatus } from '../components/Steps.js';
import { Tabs } from '../components/Tabs.js';
import { ToggleGroup } from '../components/ToggleGroup.js';
import { Tooltip } from '../components/Tooltip.js';
import { Tree } from '../components/Tree.js';
import { defineMentionSource } from '../mentions/source.js';
import { usePopover } from '../hooks/usePopover.js';
import { useTooltip } from '../hooks/useTooltip.js';
import { emulateMedia } from '../test/media.js';
import { paintedContrast } from '../test/paintedContrast.js';
import { mouse } from '../test/mouse.js';

// The motion Ben approved on 2026-11-27, and Button's press scale on
// 2026-11-28: each new token starts off (0, or a scale of 1) so Graphite
// looks and moves as before, and a brand opts in.

afterEach(async () => {
  cleanup();
  await emulateMedia([]);
});

const reduce = () => emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);

function Themed({ children, style, appearance = 'light' }: { children: ReactNode; style?: CSSProperties; appearance?: 'light' | 'dark' }) {
  return (
    <div data-appearance={appearance} data-density="comfortable" style={{ paddingBlockStart: 64, paddingInline: 48, ...style }}>
      {children}
    </div>
  );
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function transitions(el: Element, { subtree = false } = {}): CSSTransition[] {
  return el.getAnimations({ subtree }).filter((a): a is CSSTransition => a instanceof CSSTransition);
}

const props = (el: Element, options?: { subtree?: boolean }) => transitions(el, options).map((a) => a.transitionProperty);

const MOVES = ['transform', 'translate', 'scale', 'rotate'];

/** Samples `read` every frame until nothing has run for a few frames, or two seconds pass. */
async function sample<T>(read: () => T): Promise<T[]> {
  const out: T[] = [];
  const start = performance.now();
  let started = false;
  let quiet = 0;
  while (performance.now() - start < 2000) {
    await frame();
    out.push(read());
    const running = document.getAnimations().length > 0;
    started ||= running;
    quiet = started && !running ? quiet + 1 : 0;
    if (quiet > 2) break;
  }
  return out;
}

/**
 * A slide toward or from a trigger, sampled as gaps from it: it stays between
 * rest and `offset` closer, never past rest the other way, and moves a little
 * each frame, never by half the offset at once.
 */
function expectSlide(gaps: number[], rest: number, offset: number) {
  expect(gaps.length).toBeGreaterThan(2);
  expect(Math.max(...gaps)).toBeLessThanOrEqual(rest + 0.5);
  expect(Math.min(...gaps)).toBeLessThan(rest - offset / 3);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(rest - offset - 0.5);
  const steps = gaps.slice(1).map((g, i) => Math.abs(g - gaps[i]!));
  expect(Math.max(...steps)).toBeLessThan(offset / 2);
}

describe('Popover slide-in offset (popover.motion.offset)', () => {
  function Slide({ style, above = false }: { style?: CSSProperties; above?: boolean }) {
    const popover = usePopover({ defaultOpen: true });
    const trigger = popover.getTriggerProps();
    return (
      <Themed style={style}>
        <Button.Root {...trigger} style={above ? { ...trigger.style, position: 'fixed', insetBlockEnd: 16, insetInlineStart: 48 } : trigger.style}>
          Open
        </Button.Root>
        <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Slide">
          <div style={{ inlineSize: 160, blockSize: 80 }}>Body</div>
        </Popover.Root>
      </Themed>
    );
  }

  const slow = {
    ['--_todae-popover-motion-duration-enter' as string]: '600ms',
    ['--_todae-popover-motion-easing-enter' as string]: 'linear',
  };

  /** How far the popover's near edge sits from its trigger. */
  function gap(above: boolean) {
    const t = screen.getByRole('button', { name: 'Open' }).getBoundingClientRect();
    const p = screen.getByRole('dialog', { name: 'Slide' }).getBoundingClientRect();
    return above ? t.top - p.bottom : p.top - t.bottom;
  }

  it('is 0 by default, so the popover opens where it rests and only fades and grows', async () => {
    render(<Slide style={slow} />);
    const content = screen.getByRole('dialog', { name: 'Slide' });
    const running: string[] = [];
    const gaps = await sample(() => {
      running.push(...props(content));
      return gap(false);
    });
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.5);
    expect(running.some((p) => p.startsWith('margin'))).toBe(false);
    expect(getComputedStyle(content).marginBlockStart).toBe('0px');
    expect(getComputedStyle(content).translate).toBe('none');
  });

  it.each([false, true])('slides from its trigger by the offset, by layout, above %s', async (above) => {
    render(<Slide above={above} style={{ ...slow, ['--_todae-popover-motion-offset' as string]: '12px' }} />);
    const content = screen.getByRole('dialog', { name: 'Slide' });
    const gaps = await sample(() => gap(above));
    await waitFor(() => expect(content.hasAttribute('data-todae-settled')).toBe(true));
    const rest = gap(above);
    // Placed on the side it was asked for, not over its trigger.
    expect(rest).toBeGreaterThan(0);
    // It starts closer to its trigger, by up to the offset, and moves only toward rest:
    // Firefox once slid a flipped one in from the far side when its margins transitioned.
    expectSlide(gaps, rest, 12);
    expect(gaps.at(-1)).toBeCloseTo(rest, 0);
    // No transform: a tip inside stays by its trigger's laid-out box.
    expect(getComputedStyle(content).translate).toBe('none');
    expect(getComputedStyle(content).transform).toBe('none');
  });

  it.each([false, true])('slides back toward its trigger as it closes, from where it rests, staying inert, above %s', async (above) => {
    // Every engine: WebKit, which drops an animating registered length from
    // a margin on a box with position-try fallbacks, jumped it the whole
    // offset onto its trigger as the close began, then faded it there.
    function Closing() {
      const [open, setOpen] = useState(true);
      const popover = usePopover({ open, onOpenChange: setOpen });
      const trigger = popover.getTriggerProps();
      return (
        <Themed style={{ ...slow, ['--_todae-popover-motion-duration-exit' as string]: '600ms', ['--_todae-popover-motion-offset' as string]: '12px' }}>
          <Button.Root {...trigger} style={above ? { ...trigger.style, position: 'fixed', insetBlockEnd: 16, insetInlineStart: 48 } : trigger.style}>
            Open
          </Button.Root>
          <Button.Root onClick={() => setOpen(false)}>Close it</Button.Root>
          <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Slide">
            <div style={{ inlineSize: 160, blockSize: 80 }}>Body</div>
          </Popover.Root>
        </Themed>
      );
    }
    render(<Closing />);
    const content = screen.getByRole('dialog', { name: 'Slide' });
    await waitFor(() => expect(content.hasAttribute('data-todae-settled')).toBe(true), { timeout: 3000 });
    const rest = gap(above);
    expect(rest).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Close it' }));
    await waitFor(() => expect(content.hasAttribute('data-todae-exiting')).toBe(true));
    const gaps: number[] = [];
    while (content.hasAttribute('data-todae-exiting')) {
      // It takes no press or focus while it leaves.
      expect(content.inert).toBe(true);
      await frame();
      if (content.matches(':popover-open')) gaps.push(gap(above));
    }
    // It leaves from where it rests, a frame's travel at most, not the whole offset at once,
    // and goes the way the open came, step by step.
    expect(gaps[0]).toBeGreaterThan(rest - 3);
    expectSlide(gaps, rest, 12);
  });

  it('holds still under reduced motion, and still fades', async () => {
    await reduce();
    render(<Slide style={{ ...slow, ['--_todae-popover-motion-offset' as string]: '12px' }} />);
    const content = screen.getByRole('dialog', { name: 'Slide' });
    const running: string[] = [];
    const gaps = await sample(() => {
      running.push(...props(content));
      return gap(false);
    });
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.5);
    // Under reduce the slide length never changes, so its margins never transition.
    expect(running.some((p) => p.includes('slide') || p.startsWith('margin'))).toBe(false);
    expect(running).toContain('opacity');
  });
});

describe('Tooltip slide-in offset (tooltip.motion.offset)', () => {
  function Tip({ style, below = false }: { style?: CSSProperties; below?: boolean }) {
    const a = useTooltip();
    const b = useTooltip();
    const trigger = a.getTriggerProps();
    return (
      <Themed style={{ display: 'flex', gap: 8, ...style }}>
        {/* At the top of the screen, A's tip has no room above and flips below. */}
        <Button.Root tooltip={false} {...trigger} style={below ? { ...trigger.style, position: 'fixed', insetBlockStart: 0, insetInlineStart: 48 } : trigger.style}>
          A
        </Button.Root>
        <Tooltip.Root {...a.getTooltipProps()}>Tip A</Tooltip.Root>
        <Button.Root tooltip={false} {...b.getTriggerProps()}>
          B
        </Button.Root>
        <Tooltip.Root {...b.getTooltipProps()}>Tip B</Tooltip.Root>
      </Themed>
    );
  }

  const slow = {
    ['--_todae-tooltip-motion-duration-enter' as string]: '600ms',
    ['--_todae-tooltip-motion-easing-enter' as string]: 'linear',
  };

  /** How far the tip's near edge is from its trigger: above it, or below it once flipped. */
  function gap(name: 'A' | 'B', below = false) {
    const t = screen.getByRole('button', { name }).getBoundingClientRect();
    const tip = screen.queryByRole('tooltip', { name: `Tip ${name}` });
    if (!tip) return Number.NaN;
    const r = tip.getBoundingClientRect();
    return below ? r.top - t.bottom : t.top - r.bottom;
  }

  async function openCold(style: CSSProperties, below = false) {
    render(<Tip style={style} below={below} />);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'A' }));
    await screen.findByRole('tooltip', { name: 'Tip A' }, { timeout: 2000 });
  }

  it('is 0 by default, so a cold tip fades in where it rests', async () => {
    await openCold(slow);
    const tip = screen.getByRole('tooltip', { name: 'Tip A' });
    const running: string[] = [];
    const gaps = (
      await sample(() => {
        running.push(...props(tip));
        return gap('A');
      })
    ).filter((g) => !Number.isNaN(g));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.5);
    expect(running.some((p) => p.startsWith('margin'))).toBe(false);
  });

  it.each([false, true])('slides a cold tip in from its trigger by the offset, flipped below %s', async (below) => {
    await openCold({ ...slow, ['--_todae-tooltip-motion-offset' as string]: '8px' }, below);
    const tip = screen.getByRole('tooltip', { name: 'Tip A' });
    const gaps = (await sample(() => gap('A', below))).filter((g) => !Number.isNaN(g));
    await waitFor(() => expect(tip.hasAttribute('data-todae-settled')).toBe(true));
    const rest = gap('A', below);
    // Placed on the side it was asked for, not over its trigger.
    expect(rest).toBeGreaterThan(0);
    expectSlide(gaps, rest, 8);
    expect(gap('A', below)).toBeCloseTo(rest, 0);
    expect(getComputedStyle(tip).translate).toBe('none');
  });

  it('shows a warm tip at rest at once, with no slide', async () => {
    render(<Tip style={{ ...slow, ['--_todae-tooltip-motion-offset' as string]: '8px' }} />);
    const a = screen.getByRole('button', { name: 'A' });
    fireEvent.pointerEnter(a);
    await screen.findByRole('tooltip', { name: 'Tip A' }, { timeout: 2000 });
    fireEvent.pointerLeave(a);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'B' }));
    const tip = await screen.findByRole('tooltip', { name: 'Tip B' }, { timeout: 100 });
    expect(tip.hasAttribute('data-todae-warm')).toBe(true);
    await frame();
    expect(props(tip)).toEqual([]);
    expect(getComputedStyle(tip).marginBlockEnd).toBe('0px');
  });

  it('holds still under reduced motion', async () => {
    await reduce();
    await openCold({ ...slow, ['--_todae-tooltip-motion-offset' as string]: '8px' });
    const tip = screen.getByRole('tooltip', { name: 'Tip A' });
    const running: string[] = [];
    const gaps = (
      await sample(() => {
        running.push(...props(tip));
        return gap('A');
      })
    ).filter((g) => !Number.isNaN(g));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.5);
    expect(running.some((p) => p.includes('slide') || p.startsWith('margin'))).toBe(false);
  });
});

describe('Skeleton variant', () => {
  const names = (el: Element) =>
    el.getAnimations().filter((a): a is CSSAnimation => a instanceof CSSAnimation).map((a) => a.animationName);

  it('pulses by default, as before', () => {
    render(
      <Themed>
        <Skeleton.Root data-testid="s" />
      </Themed>,
    );
    const el = screen.getByTestId('s');
    expect(el.getAttribute('data-variant')).toBe('pulse');
    expect(names(el).some((n) => n.includes('pulse'))).toBe(true);
  });

  it('sweeps a shimmer with variant="shimmer", by its background, never a transform', () => {
    render(
      <Themed>
        <Skeleton.Root data-testid="s" variant="shimmer" />
      </Themed>,
    );
    const el = screen.getByTestId('s');
    expect(el.getAttribute('data-variant')).toBe('shimmer');
    expect(names(el).some((n) => n.includes('shimmer'))).toBe(true);
    expect(names(el).some((n) => n.includes('pulse'))).toBe(false);
    expect(getComputedStyle(el).backgroundImage).toContain('gradient');
    expect(getComputedStyle(el).transform).toBe('none');
  });

  it.each(['pulse', 'shimmer'] as const)('holds %s still under reduced motion', async (variant) => {
    await reduce();
    render(
      <Themed>
        <Skeleton.Root data-testid="s" variant={variant} />
      </Themed>,
    );
    const el = screen.getByTestId('s');
    expect(el.getAnimations()).toEqual([]);
    expect(getComputedStyle(el).opacity).toBe('1');
    // A held shimmer is the plain block, with no band stopped across it.
    expect(getComputedStyle(el).backgroundImage).toBe('none');
  });
});

describe('Tabs panel fade (tabs.motion.panel.duration)', () => {
  function Sections({ style }: { style?: CSSProperties }) {
    return (
      <Themed style={style}>
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="Sections">
            <Tabs.Tab value="a">Alpha</Tabs.Tab>
            <Tabs.Tab value="b">Beta</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">Alpha panel</Tabs.Panel>
          <Tabs.Panel value="b">Beta panel</Tabs.Panel>
        </Tabs.Root>
      </Themed>
    );
  }

  const panel = () => screen.getByRole('tabpanel', { name: 'Beta' });

  it('is 0ms by default, so the panel swaps at once', async () => {
    render(<Sections />);
    await userEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    expect(props(panel())).toEqual([]);
    expect(getComputedStyle(panel()).opacity).toBe('1');
  });

  it('never fades the panel the page first shows', async () => {
    render(<Sections style={{ ['--_todae-tabs-motion-panel-duration' as string]: '600ms' }} />);
    await frame();
    const first = screen.getByRole('tabpanel', { name: 'Alpha' });
    expect(props(first)).toEqual([]);
    expect(getComputedStyle(first).opacity).toBe('1');
  });

  it.each(['no-preference', 'reduce'] as const)('fades the new panel in by opacity alone when a brand sets it, %s', async (motion) => {
    // @starting-style runs in Chrome; motion only has to work there.
    if (server.browser !== 'chromium') return;
    await emulateMedia([{ name: 'prefers-reduced-motion', value: motion }]);
    render(<Sections style={{ ['--_todae-tabs-motion-panel-duration' as string]: '600ms' }} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    await frame();
    // A fade moves nothing, so it keeps running under reduced motion.
    expect(props(panel())).toEqual(['opacity']);
    // The old panel goes at once, so the two never overlap.
    expect(document.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1);
  });
});

describe('Steps status color fade (steps.motion.duration)', () => {
  function Plan({ style }: { style?: CSSProperties }) {
    const [status, setStatus] = useState<StepsStatus>('pending');
    return (
      <Themed style={style}>
        <Button.Root onClick={() => setStatus('done')}>Finish</Button.Root>
        <Steps.Root aria-label="Plan">
          <Steps.Item status={status}>Run the tests</Steps.Item>
        </Steps.Root>
      </Themed>
    );
  }

  it('is 0ms by default, so a status changes its colors at once', async () => {
    render(<Plan />);
    const item = screen.getByRole('listitem');
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await frame();
    expect(props(item, { subtree: true })).toEqual([]);
    expect(item.getAttribute('data-status')).toBe('done');
  });

  it.each(['no-preference', 'reduce'] as const)('fades the step and its marker colors when a brand sets it, and moves nothing, %s', async (motion) => {
    await emulateMedia([{ name: 'prefers-reduced-motion', value: motion }]);
    render(<Plan style={{ ['--_todae-steps-motion-duration' as string]: '600ms' }} />);
    const item = screen.getByRole('listitem');
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await frame();
    // A color fade moves nothing, so it keeps running under reduced motion.
    const running = props(item, { subtree: true });
    expect(running).toEqual(expect.arrayContaining(['color', 'background-color', 'border-top-color']));
    for (const p of running) expect(MOVES).not.toContain(p);
  });
});

describe('Menu checkmarks (menu.item.check.motion.duration)', () => {
  const optIn = { ['--_todae-menu-item-check-motion-duration' as string]: '600ms' };

  function Options({ style }: { style?: CSSProperties }) {
    return (
      <Themed style={style}>
        <Menu.Root defaultOpen>
          <Menu.Trigger variant="secondary">View</Menu.Trigger>
          <Menu.Content>
            <Menu.CheckboxItem closeOnSelect={false}>Grid</Menu.CheckboxItem>
            <Menu.RadioGroup aria-label="Sort" defaultValue="name">
              <Menu.RadioItem value="name">By name</Menu.RadioItem>
              <Menu.RadioItem value="date">By date</Menu.RadioItem>
            </Menu.RadioGroup>
          </Menu.Content>
        </Menu.Root>
      </Themed>
    );
  }

  const indicator = (name: string) => screen.getByRole(name === 'Grid' ? 'menuitemcheckbox' : 'menuitemradio', { name }).firstElementChild!;

  async function settledMenu(style?: CSSProperties) {
    render(<Options style={style} />);
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(menu.hasAttribute('data-todae-settled')).toBe(true), { timeout: 2000 });
  }

  it('is 0ms by default, so a check and a dot show at once', async () => {
    await settledMenu();
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Grid' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'By date' }));
    await frame();
    expect(props(screen.getByRole('menu'), { subtree: true })).toEqual([]);
    expect(getComputedStyle(indicator('Grid')).opacity).toBe('1');
    expect(getComputedStyle(indicator('By date'), '::before').opacity).toBe('1');
  });

  it('grows the check in when a brand sets it, and hides it at once', async () => {
    await settledMenu(optIn);
    const item = screen.getByRole('menuitemcheckbox', { name: 'Grid' });
    await userEvent.click(item);
    await frame();
    expect(props(indicator('Grid'))).toEqual(expect.arrayContaining(['opacity', 'scale']));
    await Promise.all(indicator('Grid').getAnimations().map((a) => a.finished));
    expect(getComputedStyle(indicator('Grid')).opacity).toBe('1');
    await userEvent.click(item);
    await frame();
    expect(props(indicator('Grid'))).toEqual([]);
    expect(getComputedStyle(indicator('Grid')).visibility).toBe('hidden');
  });

  it('grows the radio dot in when a brand sets it', async () => {
    await settledMenu(optIn);
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'By date' }));
    await frame();
    const dot = indicator('By date');
    const running = dot.getAnimations({ subtree: true }).filter((a) => a instanceof CSSTransition && (a.effect as KeyframeEffect | null)?.pseudoElement === '::before');
    expect(running.map((a) => (a as CSSTransition).transitionProperty)).toEqual(expect.arrayContaining(['opacity', 'scale']));
  });

  it('only fades a brand\'s check under reduced motion', async () => {
    await reduce();
    await settledMenu(optIn);
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Grid' }));
    await frame();
    expect(props(indicator('Grid'))).toEqual(['opacity']);
    expect(getComputedStyle(indicator('Grid')).scale).toBe('none');
    // The radio dot only fades too.
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'By date' }));
    await frame();
    const dot = indicator('By date')
      .getAnimations({ subtree: true })
      .filter((a): a is CSSTransition => a instanceof CSSTransition && (a.effect as KeyframeEffect | null)?.pseudoElement === '::before');
    expect(dot.map((a) => a.transitionProperty)).toEqual(['opacity']);
    expect(getComputedStyle(indicator('By date'), '::before').scale).toBe('none');
  });

  it('moves the keyboard highlight at once', async () => {
    await settledMenu(optIn);
    await userEvent.keyboard('{ArrowDown}');
    await frame();
    // Nothing on any item itself transitions, only a check or dot inside.
    for (const item of screen.getByRole('menu').querySelectorAll('[role^="menuitem"]')) expect(props(item)).toEqual([]);
    expect(props(screen.getByRole('menu'), { subtree: true })).toEqual([]);
  });
});

describe('OptionList checkmarks (option.check.motion.duration)', () => {
  const optIn = { ['--_todae-option-check-motion-duration' as string]: '600ms' };

  function Fruit({ style }: { style?: CSSProperties }) {
    const [fruit, setFruit] = useState<string | null>(null);
    return (
      <Themed style={style}>
        <OptionList.Root value={fruit} onValueChange={setFruit} aria-label="Fruit">
          <OptionList.Option value="apple">Apple</OptionList.Option>
          <OptionList.Option value="pear">Pear</OptionList.Option>
        </OptionList.Root>
      </Themed>
    );
  }

  const check = (name: string) => screen.getByRole('option', { name }).querySelector('[data-todae-glyph]');

  it('is 0ms by default, so the check shows at once', async () => {
    render(<Fruit />);
    await userEvent.click(screen.getByRole('option', { name: 'Pear' }));
    await frame();
    expect(props(check('Pear')!)).toEqual([]);
    expect(getComputedStyle(check('Pear')!).opacity).toBe('1');
  });

  it('grows the check in as an option is picked, when a brand sets it', async () => {
    render(<Fruit style={optIn} />);
    await userEvent.click(screen.getByRole('option', { name: 'Pear' }));
    await frame();
    expect(props(check('Pear')!)).toEqual(expect.arrayContaining(['opacity', 'scale']));
  });

  it('only fades a brand\'s check in under reduced motion', async () => {
    await reduce();
    render(<Fruit style={optIn} />);
    await userEvent.click(screen.getByRole('option', { name: 'Pear' }));
    await frame();
    expect(props(check('Pear')!)).toEqual(['opacity']);
  });

  it('hides the check at once as the pick moves on', async () => {
    render(<Fruit style={optIn} />);
    await userEvent.click(screen.getByRole('option', { name: 'Pear' }));
    await Promise.all(check('Pear')!.getAnimations().map((a) => a.finished));
    await userEvent.click(screen.getByRole('option', { name: 'Apple' }));
    await frame();
    expect(props(check('Pear')!)).toEqual([]);
    expect(getComputedStyle(check('Pear')!).visibility).toBe('hidden');
  });

  it('draws a picked check at rest when the list shows again, as a popover opens', async () => {
    render(<Fruit style={optIn} />);
    await userEvent.click(screen.getByRole('option', { name: 'Pear' }));
    await Promise.all(check('Pear')!.getAnimations().map((a) => a.finished));
    const list = screen.getByRole('listbox');
    list.style.display = 'none';
    await frame();
    list.style.display = '';
    await frame();
    expect(props(check('Pear')!)).toEqual([]);
    expect(getComputedStyle(check('Pear')!).opacity).toBe('1');
  });

  it('moves the highlight at once', async () => {
    render(<Fruit style={optIn} />);
    const list = screen.getByRole('listbox');
    list.focus();
    await userEvent.keyboard('{ArrowDown}');
    await frame();
    expect(props(list, { subtree: true })).toEqual([]);
  });
});

describe('Button press scale (button.base.motion.press.scale)', () => {
  const optIn = {
    ['--_todae-button-base-motion-press-scale' as string]: '0.9',
    ['--_todae-control-motion-duration' as string]: '600ms',
    ['--_todae-control-motion-easing' as string]: 'linear',
  };

  function Row({ style, disabled }: { style?: CSSProperties; disabled?: 'disabled' | 'aria-disabled' }) {
    return (
      <Themed style={{ display: 'flex', alignItems: 'flex-start', gap: 8, ...style }}>
        <Button.Root
          variant="secondary"
          disabled={disabled === 'disabled'}
          aria-disabled={disabled === 'aria-disabled' ? true : undefined}
          style={{ inlineSize: 160, blockSize: 40 }}
        >
          Save
        </Button.Root>
        <Button.Root variant="secondary">Next</Button.Root>
      </Themed>
    );
  }

  const save = () => screen.getByRole('button', { name: 'Save' });

  /**
   * Whether this engine answers a container style query, which the press scale sits in. One that
   * doesn't leaves every button still, which is the default's look.
   */
  function styleQueries(): boolean {
    const style = document.createElement('style');
    style.textContent = '@container style(--probe: 1) { [data-probe-child] { order: 7; } }';
    const host = document.createElement('div');
    host.style.setProperty('--probe', '1');
    host.innerHTML = '<span data-probe-child></span>';
    document.head.append(style);
    document.body.append(host);
    const answered = getComputedStyle(host.firstElementChild!).order === '7';
    style.remove();
    host.remove();
    return answered;
  }

  /** In an engine without style queries a brand's scale never applies: the button holds still, and the test ends. */
  function scales(el: HTMLElement): boolean {
    if (styleQueries()) return true;
    expect(getComputedStyle(el).scale).toBe('none');
    return false;
  }

  /** Presses the real mouse 2px inside the button's resting start edge, where a shrunk box no longer reaches. */
  async function pressNearEdge(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    const point = [r.left + 2, r.top + r.height / 2] as const;
    await mouse.move(...point);
    await mouse.down();
    await frame();
    return point;
  }

  const layout = (el: HTMLElement) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight];

  afterEach(async () => {
    await mouse.up();
  });

  it('is 1 by default, so a press sets no scale, starts no motion and keeps its box', async () => {
    render(<Row style={{ ['--_todae-control-motion-duration' as string]: '600ms' }} />);
    const el = save();
    const rest = el.getBoundingClientRect();
    await pressNearEdge(el);
    expect(el.matches(':active')).toBe(true);
    // No scale at all, not a scale of 1, so a held button makes no stacking context or containing block.
    expect(getComputedStyle(el).scale).toBe('none');
    expect(getComputedStyle(el, '::after').content).toBe('none');
    expect(el.getBoundingClientRect().toJSON()).toEqual(rest.toJSON());
    expect(props(el)).toEqual([]);
    await mouse.up();
    await frame();
    // Letting go fades the colors back, as before, and starts no scale.
    expect(props(el).filter((p) => MOVES.includes(p))).toEqual([]);
  });

  it('shrinks a pressed button at once by a transform, grows it back when let go, and moves nothing around it', async () => {
    render(<Row style={optIn} />);
    const el = save();
    const next = screen.getByRole('button', { name: 'Next' });
    const rest = el.getBoundingClientRect();
    const restLayout = layout(el);
    const nextRest = next.getBoundingClientRect().toJSON();
    await pressNearEdge(el);
    if (!scales(el)) return;
    expect(getComputedStyle(el).scale).toBe('0.9');
    expect(el.getBoundingClientRect().width).toBeCloseTo(rest.width * 0.9, 0);
    // Pressing is instant: nothing runs while the button is held.
    expect(props(el).filter((p) => MOVES.includes(p))).toEqual([]);
    expect(layout(el)).toEqual(restLayout);
    expect(next.getBoundingClientRect().toJSON()).toEqual(nextRest);
    await mouse.up();
    await frame();
    expect(props(el)).toContain('scale');
    await waitFor(() => expect(el.getBoundingClientRect().toJSON()).toEqual(rest.toJSON()), { timeout: 2000 });
    expect(next.getBoundingClientRect().toJSON()).toEqual(nextRest);
  });

  it('keeps the hit area where the button rests, so a press near the edge keeps its hover and clicks', async () => {
    let clicks = 0;
    render(<Row style={optIn} />);
    const el = save();
    el.addEventListener('click', () => clicks++);
    const [x, y] = await pressNearEdge(el);
    if (!scales(el)) return;
    expect(getComputedStyle(el).scale).toBe('0.9');
    // The point is outside the shrunk box, and still on the button.
    expect(x).toBeLessThan(el.getBoundingClientRect().left);
    expect(document.elementFromPoint(x, y)).toBe(el);
    expect(el.matches(':hover')).toBe(true);
    // A small move along the edge doesn't flicker it off.
    await mouse.move(x, y + 4);
    await frame();
    expect(el.matches(':hover')).toBe(true);
    expect(el.matches(':active')).toBe(true);
    await mouse.up();
    expect(clicks).toBe(1);
  });

  it('never scales under reduced motion, and starts no motion when let go', async () => {
    await reduce();
    render(<Row style={optIn} />);
    const el = save();
    const rest = el.getBoundingClientRect().toJSON();
    await pressNearEdge(el);
    expect(el.matches(':active')).toBe(true);
    expect(getComputedStyle(el).scale).toBe('none');
    expect(getComputedStyle(el, '::after').content).toBe('none');
    expect(el.getBoundingClientRect().toJSON()).toEqual(rest);
    await mouse.up();
    await frame();
    expect(props(el).filter((p) => MOVES.includes(p))).toEqual([]);
  });

  it.each(['disabled', 'aria-disabled'] as const)('never scales a %s button', async (disabled) => {
    render(<Row style={optIn} disabled={disabled} />);
    const el = save();
    await pressNearEdge(el);
    expect(getComputedStyle(el).scale).toBe('none');
  });

  it('never scales a link drawn as a button with nowhere to go', async () => {
    render(
      <Themed style={optIn}>
        <Button.Root variant="secondary" render={(props) => <a {...props} />}>
          Docs
        </Button.Root>
      </Themed>,
    );
    const el = screen.getByText('Docs').closest('a')!;
    await pressNearEdge(el);
    expect(el.matches(':active')).toBe(true);
    expect(getComputedStyle(el).scale).toBe('none');
  });

  it('times only the grow-back on a keyboard-focused button, so its colors and ring change at once', async () => {
    render(<Row style={optIn} />);
    await userEvent.tab();
    const el = save();
    expect(el.matches(':focus-visible')).toBe(true);
    const style = getComputedStyle(el);
    expect(style.transitionProperty).toBe('scale');
    expect(style.transitionDuration).toBe('0.6s');
  });

  it.each(['Button.Group', 'ToggleGroup'] as const)('keeps the joined segments of a %s at their size', async (group) => {
    render(
      <Themed style={optIn}>
        {group === 'Button.Group' ? (
          <Button.Group aria-label="Align">
            <Button.Root variant="secondary">Left</Button.Root>
            <Button.Root variant="secondary">Right</Button.Root>
          </Button.Group>
        ) : (
          <ToggleGroup.Root aria-label="Align">
            <ToggleGroup.Item value="left">Left</ToggleGroup.Item>
            <ToggleGroup.Item value="right">Right</ToggleGroup.Item>
          </ToggleGroup.Root>
        )}
      </Themed>,
    );
    const el = screen.getByRole('button', { name: 'Left' });
    await pressNearEdge(el);
    expect(el.matches(':active')).toBe(true);
    expect(getComputedStyle(el).scale).toBe('none');
  });

  it('grows a toggle back as it is let go pressed', async () => {
    render(
      <Themed style={optIn}>
        <Button.Root variant="secondary" defaultPressed={false}>
          Bold
        </Button.Root>
      </Themed>,
    );
    const el = screen.getByRole('button', { name: 'Bold' });
    await pressNearEdge(el);
    if (!scales(el)) return;
    expect(getComputedStyle(el).scale).toBe('0.9');
    await mouse.up();
    await frame();
    expect(el.getAttribute('aria-pressed')).toBe('true');
    expect(props(el)).toEqual(['scale']);
  });

  it("keeps an icon-only button's own tip on its trigger, with no jump, while the button is pressed and let go", async () => {
    render(
      <Themed style={optIn}>
        <Button.Root variant="secondary" aria-label="Archive">
          <Button.Icon>+</Button.Icon>
        </Button.Root>
      </Themed>,
    );
    const el = screen.getByRole('button', { name: 'Archive' });
    const r = el.getBoundingClientRect();
    await mouse.move(r.left + r.width / 2, r.top + r.height / 2);
    const tip = await screen.findByRole('tooltip', { hidden: true }, { timeout: 3000 });
    await waitFor(() => expect(tip.matches(':popover-open')).toBe(true), { timeout: 3000 });
    await waitFor(() => expect(document.getAnimations()).toEqual([]), { timeout: 3000 });
    // The tip sits over the button: its gap to the button's top edge, and how far its center is off the button's.
    const place = () => {
      if (!tip.matches(':popover-open')) return null;
      const t = tip.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return { bottom: t.bottom, gap: b.top - t.bottom, off: t.left + t.width / 2 - (b.left + b.width / 2) };
    };
    const rest = place()!;
    expect(rest.gap).toBeGreaterThan(0);
    await mouse.down();
    await frame();
    if (!scales(el)) return;
    expect(getComputedStyle(el).scale).toBe('0.9');
    // Held, nothing runs, so a few frames show where it stays.
    const held: (ReturnType<typeof place>)[] = [];
    for (let i = 0; i < 4; i++) {
      await frame();
      held.push(place());
    }
    await mouse.up();
    const released = await sample(place);
    const shown = [...held, ...released].filter((p) => p !== null);
    expect(shown.length).toBeGreaterThan(6);
    // On every frame the tip keeps its gap to the button as drawn, moving with it as one, or on every frame it
    // holds still where it rests: one or the other throughout, never placed off its trigger, nor left behind.
    const follows = shown.every((p) => Math.abs(p.gap - rest.gap) < 0.1);
    const holdsStill = shown.every((p) => Math.abs(p.bottom - rest.bottom) < 0.1);
    expect(follows || holdsStill).toBe(true);
    for (const p of shown) expect(Math.abs(p.off)).toBeLessThan(0.5);
    // Held, it stays put; growing back over 600ms, it moves a little each frame, never the whole press at once.
    const heldShown = held.filter((p) => p !== null);
    // The tip stays open on every held frame.
    expect(heldShown).toHaveLength(4);
    for (const p of heldShown) expect(Math.abs(p.bottom - heldShown[0]!.bottom)).toBeLessThan(0.1);
    const press = (r.height * (1 - 0.9)) / 2;
    const back = [heldShown.at(-1)!, ...released.filter((p) => p !== null)];
    for (let i = 1; i < back.length; i++) expect(Math.abs(back[i]!.bottom - back[i - 1]!.bottom)).toBeLessThan(press / 4);
    expect(place()).toEqual(rest);
  });
});

describe('Hover fades beyond Button, Chip, Link and Pagination (control.motion.extended.duration)', () => {
  // Ben approved these on 2026-11-28, off by default like the motion above.
  const optIn = {
    ['--_todae-control-motion-extended-duration' as string]: '600ms',
    // Graphite's field border keeps its color under the pointer, so a brand's hover border shows the fade.
    ['--_todae-field-border-hover' as string]: 'oklch(0.4 0.1 255)',
  };
  const people = defineMentionSource<{ name: string }>({
    char: '@',
    label: 'People',
    options: [{ value: 'mina', label: 'Mina Park' }],
    resolve: () => ({ name: 'Mina Park' }),
  });

  // The pointer stays where the last test left it, which may be where these controls render.
  beforeEach(async () => {
    await userEvent.unhover(document.body);
  });

  function Controls({ style, appearance, current, invalid = false }: { style?: CSSProperties; appearance?: 'light' | 'dark'; current?: 'nav' | 'contents'; invalid?: boolean }) {
    return (
      <Themed style={style} appearance={appearance}>
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="Sections">
            <Tabs.Tab value="a">Alpha</Tabs.Tab>
            <Tabs.Tab value="b">Beta</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">Alpha panel</Tabs.Panel>
          <Tabs.Panel value="b">Beta panel</Tabs.Panel>
        </Tabs.Root>
        <Nav.Root aria-label="Docs">
          <Nav.Group>
            <Nav.Item>
              <Nav.Link href="#tokens" aria-current={current === 'nav' ? 'page' : undefined}>
                Tokens
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Branch label="Field pages">
                <Nav.Item>
                  <Nav.Link href="#select">Select</Nav.Link>
                </Nav.Item>
              </Nav.Branch>
            </Nav.Item>
          </Nav.Group>
        </Nav.Root>
        <Contents.Root>
          <Contents.Item>
            <Contents.Link href="#usage" aria-current={current === 'contents' ? 'location' : undefined}>
              Usage
            </Contents.Link>
          </Contents.Item>
        </Contents.Root>
        <Tree.Root aria-label="Files" onValueChange={() => undefined}>
          <Tree.Item value="readme">
            <Tree.Label data-testid="row">README.md</Tree.Label>
          </Tree.Item>
          <Tree.Item value="license">
            <Tree.Label data-testid="next-row">LICENSE</Tree.Label>
          </Tree.Item>
        </Tree.Root>
        <Mention.Root source={people} id="mina">
          @Mina Park
        </Mention.Root>
        <Field.Root aria-label="Quantity" data-testid="shell" invalid={invalid}>
          <Field.NumberInput value={5} onValueChange={() => undefined} />
          <Field.Increment>Add one</Field.Increment>
        </Field.Root>
        <Field.Root aria-label="Code" data-testid="code">
          <Field.OneTimeCode value="" onValueChange={() => undefined} />
        </Field.Root>
        <Form.Root onSubmit={(event) => event.preventDefault()}>
          <Form.Summary />
          <Fieldset.Root>
            <Fieldset.Legend>Plan</Fieldset.Legend>
            <RadioGroup.Root aria-label="Plan" name="plan">
              <RadioGroup.Item value="team" required>
                Team
              </RadioGroup.Item>
            </RadioGroup.Root>
            <ErrorMessage.Root />
          </Fieldset.Root>
          <Button.Root type="submit">Send</Button.Root>
        </Form.Root>
        <Calendar.Root aria-label="Start" locale="en-US" defaultValue={Temporal.PlainDate.from('2026-10-13')}>
          <Calendar.Header />
          <Calendar.Grid />
        </Calendar.Root>
        <div style={{ inlineSize: 320, blockSize: 80 }}>
          <Splitter.Root defaultValue={100}>
            <Splitter.Panel>Files</Splitter.Panel>
            <Splitter.Handle aria-label="Resize" />
            <Splitter.Panel>Main</Splitter.Panel>
          </Splitter.Root>
        </div>
      </Themed>
    );
  }

  /** Each control the pointer rests on, and the color its hover fade runs. */
  /**
   * `at` is where the pointer rests when it isn't `el`; `subtree` reads a fade on a pseudo-element;
   * `text` marks a control that paints text, so the contrast check must have measured it.
   */
  type Hovered = { name: string; el: Element; at?: Element; fades: string; subtree?: boolean; text?: boolean };
  const hovered = (): Hovered[] => [
    { name: 'tab', el: screen.getByRole('tab', { name: 'Beta' }), fades: 'background-color', text: true },
    { name: 'nav link', el: screen.getByRole('link', { name: 'Tokens' }), fades: 'background-color', text: true },
    { name: 'contents link', el: screen.getByRole('link', { name: 'Usage' }), fades: 'color', text: true },
    { name: 'tree row', el: screen.getByTestId('row'), fades: 'background-color', text: true },
    { name: 'mention', el: screen.getByRole('button', { name: /Mina Park/ }), fades: 'background-color', text: true },
    { name: 'field', el: screen.getByTestId('shell'), fades: 'border-top-color' },
    { name: 'stepper', el: screen.getByRole('button', { name: 'Add one' }), fades: 'background-color' },
    { name: 'calendar day', el: screen.getByRole('button', { name: 'Tuesday, October 20, 2026' }), fades: 'background-color', text: true },
    { name: 'calendar heading', el: screen.getByRole('button', { name: 'October 2026' }), fades: 'background-color', text: true },
    { name: 'calendar month button', el: screen.getByRole('button', { name: 'Previous month' }), fades: 'background-color' },
    { name: 'nav branch toggle', el: screen.getByText('Field pages').closest('summary')!, fades: 'background-color', text: true },
    { name: 'splitter handle', el: screen.getByRole('separator', { name: 'Resize' }), fades: 'background-color', subtree: true },
    // The input lies over the boxes and takes the pointer; the shell's hover draws the boxes' border.
    { name: 'code box', el: screen.getByTestId('code').querySelector('[data-todae-focus-ring] > span')!, at: screen.getByRole('textbox', { name: 'Code' }), fades: 'border-top-color' },
  ];

  /** Fails the form so its summary lists the radio group, which has no id, as a button. */
  async function summaryButton() {
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    return screen.findByRole('button', { name: 'Plan' });
  }

  it('is 0ms by default, so their hover colors change at once', async () => {
    render(<Controls />);
    for (const { name, el, at, subtree } of [...hovered(), { name: 'summary button', el: await summaryButton(), fades: 'text-decoration-color' }]) {
      await userEvent.hover(at ?? el);
      await frame();
      expect({ name, running: props(el, { subtree }) }).toEqual({ name, running: [] });
    }
  });

  it.each(['no-preference', 'reduce'] as const)('fades each hover color when a brand sets it, and moves nothing, %s', async (motion) => {
    await emulateMedia([{ name: 'prefers-reduced-motion', value: motion }]);
    render(<Controls style={optIn} />);
    // Like a link, it keeps its ink and darkens its underline.
    const summary: Hovered = { name: 'summary button', el: await summaryButton(), fades: 'text-decoration-color' };
    for (const { name, el, at, fades, subtree } of [...hovered(), summary]) {
      await userEvent.hover(at ?? el);
      await frame();
      // A color fade moves nothing, so it keeps running under reduced motion, as Button's does.
      const running = props(el, { subtree });
      expect({ name, fades: running.includes(fades) }).toEqual({ name, fades: true });
      for (const p of running) expect(MOVES).not.toContain(p);
      expect(running.some((p) => p.startsWith('outline'))).toBe(false);
    }
  });

  it.each(['light', 'dark'] as const)('keeps text above the APCA floors halfway through each fade, %s', async (appearance) => {
    // Painted as an app paints its page, as the a11y tests do, so each fade's text has a backdrop to measure.
    const page = { ...optIn, background: 'var(--todae-color-bg-canvas)', color: 'var(--todae-color-fg-default)' };
    const { container } = render(<Controls style={page} appearance={appearance} />);
    const summary: Hovered = { name: 'summary button', el: await summaryButton(), fades: 'text-decoration-color', text: true };
    for (const { name, el, at, subtree, text } of [...hovered(), summary]) {
      await userEvent.hover(at ?? el);
      await frame();
      const fades = transitions(el, { subtree });
      expect({ name, fading: fades.length > 0 }).toEqual({ name, fading: true });
      // Halfway between the resting and hover colors, where the two mix most.
      for (const fade of fades) {
        fade.pause();
        fade.currentTime = 300;
      }
      const painted = paintedContrast(container);
      expect({ name, low: painted.low }).toEqual({ name, low: [] });
      if (text) expect({ name, measured: painted.checked.some((node) => el.contains(node)) }).toEqual({ name, measured: true });
      for (const fade of fades) fade.finish();
    }
  });

  it("fades the splitter handle's line, not the handle", async () => {
    render(<Controls style={optIn} />);
    const handle = screen.getByRole('separator', { name: 'Resize' });
    await userEvent.hover(handle);
    await frame();
    const line = transitions(handle, { subtree: true });
    expect(line.map((a) => a.transitionProperty)).toContain('background-color');
    expect(line.every((a) => (a.effect as KeyframeEffect).pseudoElement === '::before')).toBe(true);
  });

  it('gives the tab and the day you pick their colors at once', async () => {
    render(<Controls style={optIn} />);
    const tab = screen.getByRole('tab', { name: 'Beta' });
    await userEvent.click(tab);
    await frame();
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(props(tab)).toEqual([]);

    const day = screen.getByRole('button', { name: 'Tuesday, October 20, 2026' });
    await userEvent.click(day);
    await frame();
    expect(day).toHaveAttribute('data-selected');
    expect(props(day)).toEqual([]);
  });

  it('stops a running hover fade for focus, a pick, an error and the current page', async () => {
    const { rerender } = render(<Controls style={optIn} />);
    const fading = async (el: Element) => {
      await userEvent.hover(el);
      await frame();
      expect(props(el).length).toBeGreaterThan(0);
    };

    const shell = screen.getByTestId('shell');
    await fading(shell);
    await userEvent.click(screen.getByRole('spinbutton'));
    await frame();
    expect(props(shell)).toEqual([]);

    const row = screen.getByTestId('row');
    await fading(row);
    await userEvent.click(row);
    await frame();
    expect(screen.getByRole('treeitem', { name: 'README.md' })).toHaveAttribute('aria-selected', 'true');
    expect(props(row)).toEqual([]);

    // The arrow key moves keyboard focus to the row under the pointer, which shows the ring at once.
    const next = screen.getByTestId('next-row');
    await fading(next);
    await userEvent.keyboard('{ArrowDown}');
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'LICENSE' }));
    expect(props(next)).toEqual([]);

    // An error and the current page or section come from the app, while the pointer may rest there.
    await userEvent.unhover(document.body);
    await fading(shell);
    rerender(<Controls style={optIn} invalid />);
    await frame();
    expect(props(shell)).toEqual([]);

    // Each link turns current on its own, so the other one stays at rest.
    for (const [name, current] of [['Tokens', 'nav'], ['Usage', 'contents']] as const) {
      const link = screen.getByRole('link', { name });
      await fading(link);
      rerender(<Controls style={optIn} invalid current={current} />);
      await frame();
      expect({ name, running: props(link) }).toEqual({ name, running: [] });
      rerender(<Controls style={optIn} invalid />);
      await userEvent.unhover(document.body);
      await frame();
      for (const a of document.getAnimations()) a.finish();
    }
  });
});

describe('Tooltip origin-aware scale (tooltip.motion.scale)', () => {
  function Tip({ style, below = false }: { style?: CSSProperties; below?: boolean }) {
    const a = useTooltip();
    const b = useTooltip();
    const trigger = a.getTriggerProps();
    return (
      <Themed style={{ display: 'flex', gap: 8, ...style }}>
        <Button.Root tooltip={false} {...trigger} style={below ? { ...trigger.style, position: 'fixed', insetBlockStart: 0, insetInlineStart: 48 } : trigger.style}>
          A
        </Button.Root>
        <Tooltip.Root {...a.getTooltipProps()}>Tip A</Tooltip.Root>
        <Button.Root tooltip={false} {...b.getTriggerProps()}>
          B
        </Button.Root>
        <Tooltip.Root {...b.getTooltipProps()}>Tip B</Tooltip.Root>
      </Themed>
    );
  }

  const slow = {
    ['--_todae-tooltip-motion-duration-enter' as string]: '600ms',
    ['--_todae-tooltip-motion-easing-enter' as string]: 'linear',
  };

  async function openCold(style: CSSProperties, below = false) {
    render(<Tip style={style} below={below} />);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'A' }));
    return screen.findByRole('tooltip', { name: 'Tip A' }, { timeout: 2000 });
  }

  it('is 1 by default, so a cold tip keeps its size while aiming --_origin', async () => {
    const tip = await openCold(slow);
    expect(tip.style.getPropertyValue('--_origin')).toBe('center bottom');
    const widths = await sample(() => tip.getBoundingClientRect().width);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.5);
  });

  it.each([false, true])('grows a cold tip from its trigger-facing edge when a brand sets tooltip.motion.scale, flipped below %s', async (below) => {
    const tip = await openCold({ ...slow, ['--_todae-tooltip-motion-scale' as string]: '0.85' }, below);
    expect(tip.style.getPropertyValue('--_origin')).toBe(below ? 'center top' : 'center bottom');
    const running: string[] = [];
    const widths = await sample(() => {
      running.push(...props(tip));
      return tip.getBoundingClientRect().width;
    });
    await waitFor(() => expect(tip.hasAttribute('data-todae-settled')).toBe(true));
    const rest = tip.getBoundingClientRect().width;
    expect(running).toContain('scale');
    expect(Math.min(...widths)).toBeLessThan(rest * 0.96);
    expect(widths.at(-1)).toBeCloseTo(rest, 0);
  });

  it('shows a warm tip at rest at once, with no scale', async () => {
    render(<Tip style={{ ...slow, ['--_todae-tooltip-motion-scale' as string]: '0.85' }} />);
    const a = screen.getByRole('button', { name: 'A' });
    fireEvent.pointerEnter(a);
    await screen.findByRole('tooltip', { name: 'Tip A' }, { timeout: 2000 });
    fireEvent.pointerLeave(a);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'B' }));
    const tip = await screen.findByRole('tooltip', { name: 'Tip B' }, { timeout: 100 });
    expect(tip.hasAttribute('data-todae-warm')).toBe(true);
    await frame();
    expect(props(tip)).toEqual([]);
    expect(getComputedStyle(tip).scale).toBe('none');
  });

  it('never scales under reduced motion, and still fades', async () => {
    await reduce();
    const tip = await openCold({ ...slow, ['--_todae-tooltip-motion-scale' as string]: '0.85' });
    const running: string[] = [];
    await sample(() => {
      running.push(...props(tip));
      return tip.getBoundingClientRect().width;
    });
    expect(running).toContain('opacity');
    expect(running).not.toContain('scale');
    expect(getComputedStyle(tip).scale).toBe('none');
  });
});

describe('ToggleGroup sliding active thumb (togglegroup.motion.duration)', () => {
  const optIn = {
    ['--_todae-togglegroup-motion-duration' as string]: '600ms',
    ['--_todae-togglegroup-motion-easing' as string]: 'linear',
    ['--_todae-togglegroup-gap' as string]: '4px',
  };

  function Segmented({ style, defaultValue = 'left' }: { style?: CSSProperties; defaultValue?: string | null }) {
    return (
      <Themed style={style}>
        <ToggleGroup.Root aria-label="Align" defaultValue={defaultValue}>
          <ToggleGroup.Item value="left">Left</ToggleGroup.Item>
          <ToggleGroup.Item value="right">Right option</ToggleGroup.Item>
        </ToggleGroup.Root>
      </Themed>
    );
  }

  function thumbRects() {
    const group = screen.getByRole('group', { name: 'Align' });
    const pressed = screen.getByRole('button', { pressed: true });
    const style = getComputedStyle(group, '::before');
    const g = group.getBoundingClientRect();
    return {
      group,
      content: style.content,
      visibility: style.visibility,
      thumb: {
        left: g.left + group.clientLeft + parseFloat(style.left),
        top: g.top + group.clientTop + parseFloat(style.top),
        width: parseFloat(style.width),
        height: parseFloat(style.height),
      },
      item: pressed.getBoundingClientRect(),
    };
  }

  function supportsStyleQueries(): boolean {
    const style = document.createElement('style');
    style.textContent = '@container style(--tg-probe: 1) { [data-tg-probe] { order: 7; } }';
    const host = document.createElement('div');
    host.style.setProperty('--tg-probe', '1');
    host.innerHTML = '<span data-tg-probe></span>';
    document.head.append(style);
    document.body.append(host);
    const answered = getComputedStyle(host.firstElementChild!).order === '7';
    style.remove();
    host.remove();
    return answered;
  }

  it('is 0ms by default, so no sliding thumb pseudo-element is drawn', () => {
    render(<Segmented />);
    const group = screen.getByRole('group', { name: 'Align' });
    expect(getComputedStyle(group, '::before').content).toBe('none');
  });

  it('tracks the pressed item with a sliding ::before thumb when a brand sets togglegroup.motion.duration', async () => {
    render(<Segmented style={optIn} />);
    const group = screen.getByRole('group', { name: 'Align' });
    if (!supportsStyleQueries() || !CSS.supports('anchor-name', '--todae-toggle')) {
      expect(getComputedStyle(group, '::before').content).toBe('none');
      return;
    }
    const start = thumbRects();
    expect(start.content).not.toBe('none');
    expect(start.thumb.left).toBeCloseTo(start.item.left, 0);
    expect(start.thumb.width).toBeCloseTo(start.item.width, 0);

    await userEvent.click(screen.getByRole('button', { name: 'Right option' }));
    await frame();
    await frame();
    if (server.browser === 'chromium') {
      const running = group.getAnimations({ subtree: true }).filter((a): a is CSSTransition => a instanceof CSSTransition && a.playState === 'running');
      expect(running.length).toBeGreaterThan(0);
    }
    await Promise.all(group.getAnimations({ subtree: true }).map((a) => a.finished));
    const end = thumbRects();
    expect(end.thumb.left).toBeCloseTo(end.item.left, 0);
    expect(end.thumb.width).toBeCloseTo(end.item.width, 0);

    // Clearing selection hides the thumb.
    await userEvent.click(screen.getByRole('button', { name: 'Right option' }));
    expect(getComputedStyle(group, '::before').visibility).toBe('hidden');
  });

  it('snaps the thumb at once under reduced motion', async () => {
    await reduce();
    render(<Segmented style={optIn} />);
    const group = screen.getByRole('group', { name: 'Align' });
    if (!supportsStyleQueries() || !CSS.supports('anchor-name', '--todae-toggle')) {
      expect(getComputedStyle(group, '::before').content).toBe('none');
      return;
    }
    await userEvent.click(screen.getByRole('button', { name: 'Right option' }));
    await frame();
    expect(props(group, { subtree: true })).toEqual([]);
    const now = thumbRects();
    expect(now.thumb.left).toBeCloseTo(now.item.left, 0);
  });
});
