import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import '@tounsoo/todae/todae.css';
import { Tabs, ThemeProvider } from '@tounsoo/todae';
import { apcaContrast, type Rgb } from '../../../packages/design-system/src/color/apca';
import { PRESETS } from '../components/playground/presets';

// presets.contrast.test.ts measures "tabs.indicator.color" on "tabs.border"
// from the token files. That pair is only right while the stylesheet draws the
// line under the tabs with one and the selected tab's indicator with the
// other, so this test reads what Chromium resolves for the line and the
// indicator as the Playground renders them, and holds the indicator to Lc 30
// on the line it lies on.

afterEach(cleanup);

const MODES = ['light', 'dark'] as const;

/** A CSS color as the browser paints it over `under`, as gamma-encoded sRGB in [0, 1]. */
function painted(color: string, under: readonly string[] = []): Rgb {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('no 2d canvas');
  for (const layer of [...under, color]) {
    context.fillStyle = layer;
    context.fillRect(0, 0, 1, 1);
  }
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** The color of the line under a horizontal list: the first color in its background gradient. */
function trackColor(list: HTMLElement): string {
  const image = getComputedStyle(list).backgroundImage;
  const color = /(?:oklch|oklab|lab|lch|rgba?|hsla?|color)\([^()]*\)/.exec(image)?.[0];
  if (!color) throw new Error(`the tab list draws no line: background-image is "${image}"`);
  return color;
}

/** The color of the selected tab's indicator: the list's anchored box where the browser has anchor positioning, else the tab's own. */
function indicatorColor(list: HTMLElement, tab: HTMLElement): string {
  for (const host of [list, tab]) {
    const after = getComputedStyle(host, '::after');
    if (after.content !== 'none' && after.content !== 'normal') return after.backgroundColor;
  }
  throw new Error('no indicator is drawn under the selected tab');
}

/** The page color the stage paints behind the tabs. */
function canvasColor(stage: HTMLElement): string {
  const probe = document.createElement('span');
  probe.style.color = 'var(--todae-color-bg-canvas)';
  stage.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

describe('the tab indicator each preset paints', () => {
  for (const preset of PRESETS) {
    for (const mode of MODES) {
      it(`${preset.name} ${mode}: the selected tab's indicator is at least Lc 30 on the line under the tabs`, () => {
        render(
          <ThemeProvider data-testid="stage" appearance={mode} overrides={preset[mode]}>
            <Tabs.Root defaultValue="day">
              <Tabs.List aria-label="Range">
                <Tabs.Tab value="day">Day</Tabs.Tab>
                <Tabs.Tab value="week">Week</Tabs.Tab>
                <Tabs.Tab value="month">Month</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="day">Day</Tabs.Panel>
              <Tabs.Panel value="week">Week</Tabs.Panel>
              <Tabs.Panel value="month">Month</Tabs.Panel>
            </Tabs.Root>
          </ThemeProvider>,
        );
        const list = screen.getByRole('tablist', { name: 'Range' });
        const tab = screen.getByRole('tab', { name: 'Day' });
        const page = canvasColor(screen.getByTestId('stage'));
        const track = trackColor(list);
        const indicator = indicatorColor(list, tab);
        const lc = Math.abs(apcaContrast(painted(indicator, [page, track]), painted(track, [page])));
        expect(lc, `${preset.name} ${mode}: indicator ${indicator} on track ${track} is Lc ${lc.toFixed(1)}`).toBeGreaterThanOrEqual(30);
      });
    }
  }
});
