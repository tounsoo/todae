import { act, render, screen, waitFor, within } from '@testing-library/react';
import type { CSSProperties, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { server } from 'vitest/browser';
import { Disclosure } from '../components/Disclosure.js';
import { Nav } from '../components/Nav.js';
import { Toast } from '../components/Toast.js';
import { Tree } from '../components/Tree.js';
import { createToaster } from '../components/toaster.js';
import { emulateMedia } from '../test/media.js';

// Chrome sizes to and from auto; the other engines keep showing and hiding
// Disclosure's, Nav's and Toast's content at once, so those tests check them
// for that. Tree's group moves by a grid row, in every engine.
const sizesToAuto = CSS.supports('block-size', 'calc-size(auto, size)');

/** Whether the engine answers a container style query, which CSS.supports can't say. */
function hasStyleQueries(): boolean {
  const sheet = document.createElement('style');
  sheet.textContent = '@container style(--probe-on: 1) { .style-query-probe { --probe-hit: 1; } }';
  const host = document.createElement('div');
  host.style.setProperty('--probe-on', '1');
  const probe = document.createElement('span');
  probe.className = 'style-query-probe';
  host.append(probe);
  document.head.append(sheet);
  document.body.append(host);
  try {
    return getComputedStyle(probe).getPropertyValue('--probe-hit').trim() === '1';
  } finally {
    host.remove();
    sheet.remove();
  }
}

/** Slow, even motion, so a frame partway through lands well inside it. */
function slow(component: string, phases: ('enter' | 'exit')[] = ['enter', 'exit']): CSSProperties {
  const style: Record<string, string> = {};
  for (const phase of phases) {
    style[`--_todae-${component}-motion-duration-${phase}`] = '4s';
    style[`--_todae-${component}-motion-easing-${phase}`] = 'linear';
  }
  return style as CSSProperties;
}

function Themed({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div data-appearance="light" data-density="comfortable" style={style}>
      {children}
    </div>
  );
}

const frames = async (count: number) => {
  for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const height = (el: Element) => el.getBoundingClientRect().height;

/** A disclosure, and twins that show the heights it opens and closes to. */
function Disclosures({ style, open }: { style?: CSSProperties; open?: boolean }) {
  return (
    <Themed style={style}>
      <Disclosure.Root data-testid="closed">
        <Disclosure.Summary>What is Todae?</Disclosure.Summary>
        <p>A base for company design systems.</p>
      </Disclosure.Root>
      <Disclosure.Root data-testid="moving" open={open}>
        <Disclosure.Summary>What is Todae?</Disclosure.Summary>
        <p>A base for company design systems.</p>
        <p style={{ position: 'relative' }}>
          It ships no icons.
          {/* Sticks out below the content, as a product's own dropdown might. */}
          <span data-testid="sticks-out" style={{ position: 'absolute', insetBlockStart: '100%', insetInlineStart: 0, inlineSize: 40, blockSize: 40, background: 'red' }} />
        </p>
      </Disclosure.Root>
      <Disclosure.Root data-testid="reference" open>
        <Disclosure.Summary>What is Todae?</Disclosure.Summary>
        <p>A base for company design systems.</p>
        <p>It ships no icons.</p>
      </Disclosure.Root>
      <div style={{ blockSize: 200 }} />
    </Themed>
  );
}

/**
 * Opens `moving` and checks it takes the height of `reference`, which was always
 * open, in the same task, before any frame, so the check never rests on when the
 * browser starts a transition, and that it still has it two frames later.
 */
async function opensAtOnce(moving: HTMLDetailsElement, reference: Element) {
  expect(height(moving)).toBeLessThan(height(reference));
  moving.open = true;
  expect(height(moving)).toBeCloseTo(height(reference), 0);
  await frames(2);
  expect(height(moving)).toBeCloseTo(height(reference), 0);
}

/** Whether a press at the middle of `el` lands on it. */
function hits(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
}

afterEach(async () => {
  await emulateMedia([]);
});

describe('Disclosure content height', () => {
  it.runIf(sizesToAuto)('grows from nothing to the content height as it opens, clipped until it has grown', async () => {
    render(<Disclosures style={slow('disclosure')} />);
    const moving = screen.getByTestId('moving') as HTMLDetailsElement;
    const closed = height(moving);
    const open = height(screen.getByTestId('reference'));
    moving.open = true;
    await frames(2);
    // No margin arrives at once: it starts from where it was.
    expect(height(moving) - closed).toBeLessThan(3);
    await wait(400);
    const partway = height(moving);
    expect(partway).toBeGreaterThan(closed + 0.5);
    expect(partway).toBeLessThan(open - 1);
    // Clipped while it grows: what sticks out of the content isn't drawn.
    expect(hits(screen.getByTestId('sticks-out'))).toBe(false);
  });

  it.runIf(sizesToAuto)('ends at the height of one that was always open, and stops clipping', async () => {
    render(<Disclosures />);
    const moving = screen.getByTestId('moving') as HTMLDetailsElement;
    // Read closed first, so the browser has a style to move from.
    expect(height(moving)).toBeLessThan(height(screen.getByTestId('reference')));
    moving.open = true;
    // Its children's margins are inside from the first frame, so it ends where the twin sits.
    await waitFor(() => {
      expect(height(moving)).toBeCloseTo(height(screen.getByTestId('reference')), 0);
      expect(hits(screen.getByTestId('sticks-out'))).toBe(true);
    });
  });

  it.runIf(sizesToAuto)('shrinks to nothing as it closes, clipped at once', async () => {
    render(<Disclosures style={slow('disclosure')} open />);
    const moving = screen.getByTestId('moving') as HTMLDetailsElement;
    const closed = height(screen.getByTestId('closed'));
    const open = height(moving);
    expect(open).toBeCloseTo(height(screen.getByTestId('reference')), 0);
    moving.open = false;
    await frames(2);
    // No margin leaves at once: it starts from where it was.
    expect(open - height(moving)).toBeLessThan(3);
    await wait(400);
    const partway = height(moving);
    expect(partway).toBeLessThan(open - 0.5);
    expect(partway).toBeGreaterThan(closed + 1);
    expect(hits(screen.getByTestId('sticks-out'))).toBe(false);
  });

  it('takes its full height at once under reduced motion', async () => {
    await emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    render(<Disclosures style={slow('disclosure')} />);
    await opensAtOnce(screen.getByTestId('moving') as HTMLDetailsElement, screen.getByTestId('reference'));
  });

  it.skipIf(sizesToAuto)('opens to its full height at once where the engine cannot size to auto', async () => {
    render(<Disclosures style={slow('disclosure')} />);
    await opensAtOnce(screen.getByTestId('moving') as HTMLDetailsElement, screen.getByTestId('reference'));
  });
});

describe('Nav branch height', () => {
  function Branches({ style, open }: { style?: CSSProperties; open?: boolean }) {
    const links = (
      <>
        <Nav.Item>
          <Nav.Link href="#usage">Usage</Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link href="#billing">Billing</Nav.Link>
        </Nav.Item>
      </>
    );
    return (
      <Themed style={style}>
        <Nav.Root aria-label="Docs">
          <Nav.Item>
            <Nav.Branch label="Reports" data-testid="moving" open={open}>
              {links}
            </Nav.Branch>
          </Nav.Item>
          <Nav.Item>
            <Nav.Branch label="Reports" data-testid="reference" open>
              {links}
            </Nav.Branch>
          </Nav.Item>
          <Nav.Item>
            <Nav.Branch label="Reports" data-testid="closed">
              {links}
            </Nav.Branch>
          </Nav.Item>
        </Nav.Root>
      </Themed>
    );
  }

  it.runIf(sizesToAuto)('grows from nothing to its links as it opens', async () => {
    render(<Branches style={slow('nav')} />);
    const moving = screen.getByTestId('moving') as HTMLDetailsElement;
    const closed = height(moving);
    const open = height(screen.getByTestId('reference'));
    moving.open = true;
    await frames(2);
    // No margin arrives at once: it starts from where it was.
    expect(height(moving) - closed).toBeLessThan(3);
    await wait(400);
    const partway = height(moving);
    expect(partway).toBeGreaterThan(closed + 0.5);
    expect(partway).toBeLessThan(open - 1);
  });

  it.runIf(sizesToAuto)('shrinks to nothing as it closes', async () => {
    render(<Branches style={slow('nav')} open />);
    const moving = screen.getByTestId('moving') as HTMLDetailsElement;
    const closed = height(screen.getByTestId('closed'));
    const open = height(moving);
    moving.open = false;
    await frames(2);
    // No margin leaves at once: it starts from where it was.
    expect(open - height(moving)).toBeLessThan(3);
    await wait(400);
    const partway = height(moving);
    expect(partway).toBeLessThan(open - 0.5);
    expect(partway).toBeGreaterThan(closed + 1);
  });

  it('shows its links at once under reduced motion, and where the engine cannot size to auto', async () => {
    if (sizesToAuto) await emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    render(<Branches style={slow('nav')} />);
    await opensAtOnce(screen.getByTestId('moving') as HTMLDetailsElement, screen.getByTestId('reference'));
  });
});

describe('Tree group height', () => {
  /** `moving` starts as `open` says; `reference` is always open and `closed` never is. */
  function Trees({ style, open = false }: { style?: CSSProperties; open?: boolean }) {
    const children = (
      <Tree.Group>
        <Tree.Item value="a">
          <Tree.Label>a.ts</Tree.Label>
        </Tree.Item>
        <Tree.Item value="b">
          <Tree.Label>b.ts</Tree.Label>
        </Tree.Item>
        <Tree.Item value="c">
          <Tree.Label>c.ts</Tree.Label>
        </Tree.Item>
      </Tree.Group>
    );
    return (
      <Themed style={style}>
        {(['moving', 'reference', 'closed'] as const).map((name) => (
          <Tree.Root key={name} aria-label={name} defaultExpanded={name === 'reference' || (name === 'moving' && open) ? ['src'] : []}>
            <Tree.Item value="src" data-testid={name}>
              <Tree.Label>src</Tree.Label>
              {children}
            </Tree.Item>
          </Tree.Root>
        ))}
      </Themed>
    );
  }

  const toggle = async (item: HTMLElement) => {
    act(() => item.querySelector<HTMLElement>(':scope > div')!.click());
  };

  it('grows from its row to its children as it opens, and ends where an open one sits', async () => {
    render(<Trees style={slow('tree')} />);
    const moving = screen.getByTestId('moving');
    const closed = height(moving);
    const open = height(screen.getByTestId('reference'));
    await toggle(moving);
    expect(moving.getAttribute('aria-expanded')).toBe('true');
    await frames(2);
    expect(height(moving) - closed).toBeLessThan(3);
    await wait(400);
    const partway = height(moving);
    expect(partway).toBeGreaterThan(closed + 0.5);
    expect(partway).toBeLessThan(open - 1);
  });

  it('ends at the height of one that was always open', async () => {
    render(<Trees />);
    const moving = screen.getByTestId('moving');
    await toggle(moving);
    await waitFor(() => expect(height(moving)).toBeCloseTo(height(screen.getByTestId('reference')), 0));
  });

  it('shrinks to its row as it closes, still drawn but hidden from the tree at once', async () => {
    render(<Trees style={slow('tree')} open />);
    const moving = screen.getByTestId('moving');
    const open = height(moving);
    const closed = height(screen.getByTestId('closed'));
    expect(open).toBeCloseTo(height(screen.getByTestId('reference')), 0);
    await toggle(moving);
    // ARIA changes at once: the group leaves the accessibility tree as it starts to shrink.
    expect(moving.getAttribute('aria-expanded')).toBe('false');
    expect(moving.querySelector('[role=group]')!.hasAttribute('hidden')).toBe(true);
    expect(within(moving).queryByRole('treeitem', { name: 'a.ts' })).toBeNull();
    await frames(2);
    expect(open - height(moving)).toBeLessThan(3);
    await wait(400);
    const partway = height(moving);
    expect(partway).toBeLessThan(open - 0.5);
    expect(partway).toBeGreaterThan(closed + 1);
    // The rows stay drawn through the shrink and fade, rather than leaving the group empty.
    const row = moving.querySelector<HTMLElement>('[role=group] > li')!;
    expect(row.getBoundingClientRect().height).toBeGreaterThan(0);
    const group = moving.querySelector<HTMLElement>('[role=group]')!;
    const fading = Number(getComputedStyle(group).opacity);
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
    // What holds them drawn is visibility, which every engine paints through the exit. WebKit stops
    // painting a group the moment content-visibility: hidden is set, whatever transition holds it
    // (its computed value and the rows' boxes stay, so only a screenshot shows the empty group).
    expect(getComputedStyle(group).visibility).toBe('visible');
    expect(getComputedStyle(row).visibility).toBe('visible');
    expect(getComputedStyle(group).contentVisibility).toBe('visible');
    await waitFor(() => expect(height(moving)).toBeCloseTo(closed, 0), { timeout: 6000 });
    // Closed, the rows are hidden, and the group clips them at no height, so they add nothing to a scroller.
    await waitFor(() => expect(getComputedStyle(row).visibility).toBe('hidden'));
    // Only then do the rows skip layout as well, in an engine that has style queries, as a group
    // that was never open does from the start.
    const neverOpen = screen.getByTestId('closed').querySelector('[role=group]')!;
    const styleQueries = hasStyleQueries();
    if (styleQueries) expect(getComputedStyle(neverOpen).contentVisibility).toBe('hidden');
    if (styleQueries && server.browser !== 'firefox') await waitFor(() => expect(getComputedStyle(group).contentVisibility).toBe('hidden'));
    expect(height(group)).toBe(0);
    expect(getComputedStyle(group).overflowY).toBe('clip');
  });

  it('keeps the clicked row its own height while its group closes and opens', async () => {
    render(<Trees style={slow('tree')} open />);
    const moving = screen.getByTestId('moving');
    const row = moving.querySelector<HTMLElement>(':scope > div')!;
    const group = moving.querySelector<HTMLElement>('[role=group]')!;
    const rest = height(row);
    const open = height(moving);
    // It turns back partway through the close, so every sample is taken while it moves.
    for (const [direction, samples] of [['close', 8], ['open', 4]] as const) {
      await toggle(moving);
      for (let sample = 0; sample < samples; sample++) {
        await wait(100);
        // Only the group moves: the row keeps its height, and the group takes all the item has left.
        expect(height(row), `${direction}, sample ${sample}`).toBeCloseTo(rest, 1);
        expect(height(row) + height(group), `${direction}, sample ${sample}`).toBeCloseTo(height(moving), 0);
      }
      // The samples were taken partway, not at rest.
      expect(height(moving)).toBeLessThan(open - 1);
      expect(height(moving)).toBeGreaterThan(height(row) + 1);
    }
  });

  it('keeps closing when a stylesheet is added partway', async () => {
    render(<Trees style={slow('tree')} open />);
    const moving = screen.getByTestId('moving');
    const open = height(moving);
    const closed = height(screen.getByTestId('closed'));
    await toggle(moving);
    await wait(300);
    // A new stylesheet restyles the document, as a lazy chunk's does. The held --_tree-closed needs a
    // value to start from on every branch, or WebKit takes its end value here and shuts the group at once.
    const sheet = document.createElement('style');
    sheet.textContent = '.unused { color: red; }';
    document.head.append(sheet);
    try {
      await wait(300);
      expect(height(moving)).toBeLessThan(open - 0.5);
      expect(height(moving)).toBeGreaterThan(closed + 1);
      expect(height(moving.querySelector('[role=group] > li')!)).toBeGreaterThan(0);
    } finally {
      sheet.remove();
    }
  });

  it('turns back from where it is when toggled again partway', async () => {
    render(<Trees style={slow('tree')} />);
    const moving = screen.getByTestId('moving');
    const closed = height(moving);
    await toggle(moving);
    await wait(800);
    const partway = height(moving);
    expect(partway).toBeGreaterThan(closed + 0.5);
    await toggle(moving);
    await frames(2);
    // It shrinks from where it got to, rather than jumping open or shut.
    expect(Math.abs(height(moving) - partway)).toBeLessThan(5);
    await wait(300);
    expect(height(moving)).toBeLessThan(partway);
    expect(height(moving)).toBeGreaterThan(closed + 0.5);
  });

  it('only fades under reduced motion: open at once, and closed once the fade ends', async () => {
    await emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    render(<Trees style={slow('tree')} />);
    const moving = screen.getByTestId('moving');
    const open = height(screen.getByTestId('reference'));
    const group = () => moving.querySelector<HTMLElement>('[role=group]')!;
    await toggle(moving);
    expect(height(moving)).toBeCloseTo(open, 0);
    await wait(400);
    expect(height(moving)).toBeCloseTo(open, 0);
    const fadingIn = Number(getComputedStyle(group()).opacity);
    expect(fadingIn).toBeGreaterThan(0);
    expect(fadingIn).toBeLessThan(1);
    await toggle(moving);
    await wait(400);
    // In place while it fades out, never partway.
    expect(height(moving)).toBeCloseTo(open, 0);
    expect(Number(getComputedStyle(group()).opacity)).toBeLessThan(1);
    // And closed in one step once the fade ends, not before.
    const closed = height(screen.getByTestId('closed'));
    await wait(1500);
    expect(height(moving)).toBeCloseTo(open, 0);
    await waitFor(() => expect(height(moving)).toBeCloseTo(closed, 0), { timeout: 6000 });
    expect(getComputedStyle(group()).opacity).toBe('0');
  });

  it("gives a closed group inside a consumer's element no box, and pins the label to the first row", async () => {
    render(
      <Themed>
        <Tree.Root aria-label="wrapped">
          <Tree.Item value="in-element" data-testid="in-element">
            <div data-testid="wrapper">
              <Tree.Label>src</Tree.Label>
              <Tree.Group>
                <Tree.Item value="a">
                  <Tree.Label>a.ts</Tree.Label>
                </Tree.Item>
              </Tree.Group>
            </div>
          </Tree.Item>
          <Tree.Item value="extra" data-testid="extra">
            <span data-testid="badge">new</span>
            <Tree.Label>lib</Tree.Label>
            <Tree.Group>
              <Tree.Item value="b">
                <Tree.Label>b.ts</Tree.Label>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        </Tree.Root>
      </Themed>,
    );
    // The group is not the item's own child, so no grid row shrinks it: it takes no box, as before.
    const inElement = screen.getByTestId('in-element');
    await waitFor(() => expect(inElement.getAttribute('aria-expanded')).toBe('false'));
    const wrapper = screen.getByTestId('wrapper');
    expect(height(wrapper.querySelector('[role=group]')!)).toBe(0);
    expect(height(inElement)).toBeCloseTo(height(wrapper.querySelector(':scope > div')!), 1);
    // A child before the label doesn't take the label's row.
    const extra = screen.getByTestId('extra');
    const label = extra.querySelector<HTMLElement>(':scope > div')!;
    expect(label.getBoundingClientRect().top).toBeCloseTo(extra.getBoundingClientRect().top, 1);
    expect(screen.getByTestId('badge').getBoundingClientRect().top).toBeGreaterThanOrEqual(label.getBoundingClientRect().bottom - 0.5);
  });

  it("gives a wrapped group's item no gap in server HTML, before the group registers", () => {
    const Wrapped = () => (
      <Tree.Group>
        <Tree.Item value="a">
          <Tree.Label>a.ts</Tree.Label>
        </Tree.Item>
      </Tree.Group>
    );
    const html = renderToString(
      <Themed>
        <Tree.Root aria-label="server">
          <Tree.Item value="src" data-testid="server">
            <Tree.Label>src</Tree.Label>
            <Wrapped />
          </Tree.Item>
        </Tree.Root>
      </Themed>,
    );
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    try {
      const item = host.querySelector<HTMLElement>('[data-testid=server]')!;
      // The server can't see a group inside a wrapper, so the item is not a branch yet.
      expect(item.hasAttribute('aria-expanded')).toBe(false);
      expect(height(item.querySelector('[role=group]')!)).toBe(0);
      expect(height(item)).toBeCloseTo(height(item.querySelector(':scope > div')!), 1);
    } finally {
      host.remove();
    }
  });
});

describe('Toast list gap', () => {
  function Region({ style, toaster }: { style?: CSSProperties; toaster: ReturnType<typeof createToaster> }) {
    return (
      <Themed style={style}>
        <Toast.Region toaster={toaster}>
          {(toast) => (
            <Toast.Root>
              <Toast.Title>{toast.title}</Toast.Title>
            </Toast.Root>
          )}
        </Toast.Region>
      </Themed>
    );
  }

  /** Bottom placement: adds three, and returns the oldest's top, with the newest's height and the gap above it. */
  async function three(style?: CSSProperties) {
    const toaster = createToaster({ duration: Infinity });
    render(<Region toaster={toaster} style={style} />);
    // Toasts enter at the usual speed, so they have settled before one leaves.
    let newest = '';
    act(() => {
      toaster.add({ title: 'Oldest' });
      toaster.add({ title: 'Middle' });
      newest = toaster.add({ title: 'Newest' });
    });
    await screen.findByText('Newest', { selector: 'p' });
    await wait(500);
    const item = (title: string) => screen.getByText(title, { selector: 'p' }).closest('li')!;
    const top = item('Oldest').getBoundingClientRect().top;
    const gone = item('Newest').getBoundingClientRect();
    const step = gone.bottom - item('Middle').getBoundingClientRect().bottom;
    return { toaster, newest, item, top, step, start: gone.height };
  }

  it.runIf(sizesToAuto)('slides the others into the gap a leaving toast gives back', async () => {
    const { toaster, newest, item, top, step, start } = await three(slow('toast', ['exit']));
    act(() => toaster.dismiss(newest));
    await frames(2);
    await wait(400);
    // The leaving toast itself shrinks, not only the gap after it.
    expect(height(item('Newest'))).toBeLessThan(start * 0.95);
    const moved = item('Oldest').getBoundingClientRect().top - top;
    expect(moved).toBeGreaterThan(0.5);
    expect(moved).toBeLessThan(step - 1);
  });

  it('never leaves the others partway under reduced motion', async () => {
    await emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const { toaster, newest, item, top, step } = await three(slow('toast', ['exit']));
    act(() => toaster.dismiss(newest));
    await frames(2);
    await wait(400);
    // In place while the leaving toast is there, or where it left them once it
    // is gone; never partway. Today the exit is instant there, so this mostly
    // guards that the height rules stay out of reduced motion.
    const moved = item('Oldest').getBoundingClientRect().top - top;
    expect(Math.min(Math.abs(moved), Math.abs(moved - step))).toBeLessThan(0.5);
  });
});
