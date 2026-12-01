import { act, cleanup, render, screen, within } from '@testing-library/react';
import { page } from 'vitest/browser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import '@tounsoo/todae/todae.css';
import '../app/globals.css';
import { apcaContrast, type Rgb } from '../../../packages/design-system/src/color/apca';
import { Playground } from '../components/Playground';
import { PRESETS } from '../components/playground/presets';
import { Providers } from '../components/Providers';

// presets.contrast.test.ts measures "tabs.indicator.color" on "tabs.border"
// from the token files. That pair is only right while the stylesheet draws the
// line under the tabs with one and the selected tab's indicator with the
// other, and while the Playground's stage applies the preset as the token
// math assumes. So this test picks each preset and appearance on the
// Playground itself, reads what Chromium resolves for the line and the
// indicator of every tab list on the stage, and holds the indicator to Lc 30
// on the line it lies on.

const MODES = ['light', 'dark'] as const;

/** A CSS color as the browser paints it over `under`, as gamma-encoded sRGB in [0, 1]. */
function painted(color: string, under: readonly string[]): Rgb {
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

const COLOR = /(?:oklch|oklab|lab|lch|rgba?|hsla?|color)\([^()]*\)/g;

/** The color of the line under a horizontal list. The line is one solid gradient, so every color in it must match. */
function trackColor(list: HTMLElement): string {
  const image = getComputedStyle(list).backgroundImage;
  const colors = image.match(COLOR) ?? [];
  const [first] = colors;
  if (!first || image.split('gradient(').length !== 2 || colors.some((color) => color !== first)) {
    throw new Error(`the tab list's line is not one solid color: background-image is "${image}"`);
  }
  return first;
}

/** The color of the selected tab's indicator: the list's anchored box where the browser has anchor positioning, else the tab's own. */
function indicatorColor(list: HTMLElement, tab: HTMLElement): string {
  for (const host of [list, tab]) {
    const after = getComputedStyle(host, '::after');
    if (after.content !== 'none' && after.content !== 'normal') return after.backgroundColor;
  }
  throw new Error('no indicator is drawn under the selected tab');
}

/** The page color the stage paints behind its cards. */
function canvasColor(stage: HTMLElement): string {
  const probe = document.createElement('span');
  probe.style.color = 'var(--todae-color-bg-canvas)';
  stage.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

describe('the tab indicator each Playground preset paints', () => {
  beforeAll(async () => {
    await page.viewport(1280, 800);
    render(
      <Providers>
        <Playground locale="en" />
      </Providers>,
    );
  });
  afterAll(() => cleanup());

  for (const preset of PRESETS) {
    for (const mode of MODES) {
      it(`${preset.name} ${mode}: each stage tab list's selected indicator is at least Lc 30 on its line`, async () => {
        // The preset radios are visually hidden inside their cards, so pick them as a click on the card would.
        act(() => screen.getByRole('radio', { name: preset.name }).click());
        act(() => within(screen.getByRole('group', { name: 'Appearance' })).getByRole('button', { name: mode }).click());
        const stage = screen.getByRole('region', { name: 'Preview' });
        expect(stage.dataset.preset).toBe(preset.id);
        const lists = within(stage)
          .getAllByRole('tablist')
          .filter((list) => list.getAttribute('aria-orientation') !== 'vertical');
        // The motion replay's Day, Week and Month, and the activity card's tabs.
        expect(lists.length).toBeGreaterThanOrEqual(2);
        const surface = canvasColor(stage);
        for (const list of lists) {
          const tab = within(list).getAllByRole('tab', { selected: true })[0];
          if (!tab) throw new Error(`${list.getAttribute('aria-label')} has no selected tab`);
          const track = trackColor(list);
          const indicator = indicatorColor(list, tab);
          const lc = Math.abs(apcaContrast(painted(indicator, [surface, track]), painted(track, [surface])));
          expect(lc, `${preset.name} ${mode}, ${list.getAttribute('aria-label')}: indicator ${indicator} on track ${track} is Lc ${lc.toFixed(1)}`).toBeGreaterThanOrEqual(30);
        }
      });
    }
  }
});
