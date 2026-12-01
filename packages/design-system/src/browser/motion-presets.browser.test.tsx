import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Button } from '../components/Button.js';
import { Dialog } from '../components/Dialog.js';
import { Popover } from '../components/Popover.js';
import { Tooltip } from '../components/Tooltip.js';
import { usePopover } from '../hooks/usePopover.js';
import { useTooltip } from '../hooks/useTooltip.js';
import { MotionProvider, type Motion } from '../providers/MotionProvider.js';
import { ThemeProvider } from '../providers/ThemeProvider.js';
import { emulateMedia } from '../test/media.js';

// Motion presets (data-motion), which Ben approved on 2026-11-28: a preset
// retimes the roles and the curves of what appears and goes. The OS
// reduced-motion setting always wins: nothing grows or rises, fades keep the
// preset's timing, and a spring falls back to the plain enter curve.

afterEach(async () => {
  cleanup();
  await emulateMedia([]);
});

const reduce = () => emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** The core enter curve, as every engine serializes it. */
const PLAIN_ENTER = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** Each preset's role durations, in ms: the popup role's enter for Popover, the window role's for Dialog. */
const ENTER = {
  standard: { popup: 240, window: 280 },
  snappy: { popup: 200, window: 240 },
  expressive: { popup: 280, window: 300 },
  calm: { popup: 280, window: 300 },
} satisfies Record<Motion, { popup: number; window: number }>;

const PRESETS = Object.keys(ENTER) as Motion[];

type Seen = { properties: Set<string>; duration: number | null; easing: string | null };

/**
 * Watches `el`'s transitions from now until they have all ended: every
 * property that ran, and the opacity fade's duration and computed curve.
 */
async function watch(el: () => Element | null): Promise<Seen> {
  const seen: Seen = { properties: new Set(), duration: null, easing: null };
  const start = performance.now();
  let started = false;
  let quiet = 0;
  while (performance.now() - start < 2000) {
    await frame();
    const target = el();
    if (!target) continue;
    const running = target.getAnimations({ subtree: true }).filter((a): a is CSSTransition => a instanceof CSSTransition);
    for (const t of running) {
      seen.properties.add(t.transitionProperty);
      if (t.transitionProperty === 'opacity' && seen.duration === null) {
        seen.duration = Number(t.effect?.getTiming().duration);
        seen.easing = getComputedStyle(t.effect instanceof KeyframeEffect && t.effect.target ? t.effect.target : target).transitionTimingFunction.split(/,\s*(?![^()]*\))/)[0]!;
      }
    }
    started ||= running.length > 0;
    quiet = started && running.length === 0 ? quiet + 1 : 0;
    if (quiet > 2) break;
  }
  return seen;
}

function Themed({ motion, children }: { motion?: Motion; children: ReactNode }) {
  const body = (
    <div data-appearance="light" data-density="comfortable" style={{ paddingBlockStart: 64, paddingInline: 48 }}>
      {children}
    </div>
  );
  return motion ? <MotionProvider motion={motion}>{body}</MotionProvider> : body;
}

function OpenPopover({ motion }: { motion?: Motion }) {
  const popover = usePopover({ defaultOpen: true });
  return (
    <Themed motion={motion}>
      <Button.Root {...popover.getTriggerProps()}>Open</Button.Root>
      <Popover.Root {...popover.getPopoverProps()} role="dialog" aria-label="Preset">
        <div style={{ inlineSize: 160, blockSize: 80 }}>Body</div>
      </Popover.Root>
    </Themed>
  );
}

const popover = () => screen.queryByRole('dialog', { name: 'Preset' });

describe('A popover under a motion preset', () => {
  it('opens on standard with no MotionProvider, as Graphite always has', async () => {
    render(<OpenPopover />);
    const seen = await watch(popover);
    expect(seen.duration).toBe(ENTER.standard.popup);
    expect(seen.easing).toBe(PLAIN_ENTER);
    expect(seen.properties.has('scale')).toBe(true);
  });

  it.each(PRESETS)('takes the %s popup timing and grows from its trigger', async (motion) => {
    render(<OpenPopover motion={motion} />);
    const seen = await watch(popover);
    expect(seen.duration).toBe(ENTER[motion].popup);
    expect(seen.properties.has('scale')).toBe(true);
    if (motion === 'expressive') expect(seen.easing).toMatch(/^linear\(/);
    else expect(seen.easing).toMatch(/^cubic-bezier\(/);
  });

  it.each(PRESETS)('under reduced motion, %s only fades, on the preset timing, and never springs', async (motion) => {
    await reduce();
    render(<OpenPopover motion={motion} />);
    const seen = await watch(popover);
    expect(seen.duration).toBe(ENTER[motion].popup);
    expect([...seen.properties].filter((p) => ['scale', 'transform', 'translate', 'rotate'].includes(p))).toEqual([]);
    expect(seen.easing).toMatch(/^cubic-bezier\(/);
    if (motion === 'expressive') expect(seen.easing).toBe(PLAIN_ENTER);
  });
});

describe('A tooltip under a motion preset', () => {
  function Tip({ motion }: { motion: Motion }) {
    const tip = useTooltip();
    return (
      <Themed motion={motion}>
        <Button.Root tooltip={false} {...tip.getTriggerProps()}>
          A
        </Button.Root>
        <Tooltip.Root {...tip.getTooltipProps()}>Tip A</Tooltip.Root>
      </Themed>
    );
  }

  async function openCold(motion: Motion) {
    render(<Tip motion={motion} />);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'A' }));
    await screen.findByRole('tooltip', { name: 'Tip A' }, { timeout: 2000 });
    return watch(() => screen.queryByRole('tooltip', { name: 'Tip A' }));
  }

  it.each(PRESETS)('fades a cold tip in on the %s popup timing', async (motion) => {
    const seen = await openCold(motion);
    expect(seen.duration).toBe(ENTER[motion].popup);
    expect(seen.easing).toMatch(/^cubic-bezier\(/);
  });

  it.each(PRESETS)('under reduced motion, %s still fades a cold tip in on the preset timing', async (motion) => {
    await reduce();
    const seen = await openCold(motion);
    expect(seen.duration).toBe(ENTER[motion].popup);
    expect([...seen.properties].filter((p) => ['scale', 'transform', 'translate', 'rotate'].includes(p) || p.startsWith('margin'))).toEqual([]);
  });
});

describe('A dialog under a motion preset', () => {
  function OpenDialog({ motion }: { motion: Motion }) {
    return (
      <Themed motion={motion}>
        <Dialog.Root open onOpenChange={() => undefined} aria-label="Edit">
          <p>Body</p>
        </Dialog.Root>
      </Themed>
    );
  }

  const dialog = () => screen.queryByRole('dialog', { name: 'Edit' });

  it.each(PRESETS)('rises in on the %s window timing', async (motion) => {
    render(<OpenDialog motion={motion} />);
    const seen = await watch(dialog);
    expect(seen.duration).toBe(ENTER[motion].window);
    expect(seen.properties.has('top')).toBe(true);
    if (motion === 'expressive') expect(seen.easing).toMatch(/^linear\(/);
  });

  it.each(PRESETS)('under reduced motion, %s fades in place on the preset timing', async (motion) => {
    await reduce();
    render(<OpenDialog motion={motion} />);
    const seen = await watch(dialog);
    expect(seen.duration).toBe(ENTER[motion].window);
    expect([...seen.properties].filter((p) => ['top', 'scale', 'transform', 'translate', 'rotate'].includes(p) || p.startsWith('margin'))).toEqual([]);
    expect(seen.easing).toMatch(/^cubic-bezier\(/);
    // expressive's spring falls back to the plain enter curve, not its overshooting fallback.
    if (motion === 'expressive') expect(seen.easing).toBe(PLAIN_ENTER);
  });
});

describe('A spring set through ThemeProvider overrides', () => {
  const spring = { points: [0, 0.6, 1.08, 0.98, 1] } as const;

  function Overridden() {
    return (
      <ThemeProvider appearance="light" overrides={{ 'popover.motion.easing.enter': spring }}>
        <OpenPopover />
      </ThemeProvider>
    );
  }

  it('runs as linear() with no reduced-motion preference', async () => {
    render(<Overridden />);
    const seen = await watch(popover);
    expect(seen.easing).toMatch(/^linear\(/);
    expect(seen.properties.has('scale')).toBe(true);
  });

  it('becomes the plain enter curve under reduced motion, and only fades', async () => {
    await reduce();
    render(<Overridden />);
    const seen = await watch(popover);
    expect(seen.easing).toBe(PLAIN_ENTER);
    expect(seen.properties.has('scale')).toBe(false);
  });

  it('falls back under reduced motion to the plain enter curve its own provider sets', async () => {
    await reduce();
    render(
      <ThemeProvider appearance="light" overrides={{ 'motion.easing.enter': [0, 0, 0.2, 1], 'popover.motion.easing.enter': spring }}>
        <OpenPopover />
      </ThemeProvider>,
    );
    const seen = await watch(popover);
    expect(seen.easing).toBe('cubic-bezier(0, 0, 0.2, 1)');
  });
});

describe('Nested motion presets', () => {
  it('take the nearest MotionProvider, and a standard one inside resets to Graphite', async () => {
    render(
      <MotionProvider motion="expressive">
        <MotionProvider motion="standard">
          <OpenPopover />
        </MotionProvider>
      </MotionProvider>,
    );
    const seen = await watch(popover);
    expect(seen.duration).toBe(ENTER.standard.popup);
    expect(seen.easing).toBe(PLAIN_ENTER);
  });
});
