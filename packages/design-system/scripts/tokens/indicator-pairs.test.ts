import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// An indicator is a color that marks a position or an amount on a line or a
// track: the selected tab's line, the contents marker, a progress or meter
// fill. Acid's tab indicator once matched its track at Lc 0.0 because no pair
// measured it, so each one is held to a contrast pair on what it lies on.
const INDICATOR = /\.(indicator\.color|marker\.color|fill(\.[a-z-]+)?)$/;

/** Indicators with no pair, and why none can be written. */
const UNPAIRED: Record<string, string> = {
  'slider.fill': 'a native range input: the browser paints its track, so there is no track token to measure the fill on',
};

type Pair = { fg: string; bg: string };
type Declares = { $extensions: { 'dev.todae': { contrast?: Pair[] } } };

const tokens = join(import.meta.dirname, '../../tokens');
const resolver = JSON.parse(readFileSync(join(tokens, 'resolver.json'), 'utf8')) as {
  sets: Record<string, Partial<Declares>>;
  modifiers: Record<string, Partial<Declares>>;
};
const catalog = JSON.parse(readFileSync(join(tokens, 'tokens.generated.json'), 'utf8')) as {
  tokens: { path: string; type: string }[];
};

const declared = [...Object.values(resolver.sets), ...Object.values(resolver.modifiers)].flatMap(
  (entry) => entry.$extensions?.['dev.todae']?.contrast ?? [],
);
const indicators = [...new Set(catalog.tokens.filter((row) => row.type === 'color' && INDICATOR.test(row.path)).map((row) => row.path))];

describe('indicator contrast pairs', () => {
  it('finds the indicators it guards', () => {
    expect(indicators).toEqual(expect.arrayContaining(['tabs.indicator.color', 'contents.marker.color', 'progress.fill', 'slider.fill']));
  });

  it('holds every indicator color to a contrast pair, unless it is listed with the reason it has none', () => {
    const unpaired = indicators.filter((path) => !(path in UNPAIRED) && !declared.some((pair) => pair.fg === path));
    expect(unpaired, 'add a pair for each, on the line or track it lies on, to the contract set in tokens/resolver.json').toEqual([]);
  });

  it('lists only indicators that exist and still have no pair', () => {
    for (const path of Object.keys(UNPAIRED)) {
      expect(indicators, path).toContain(path);
      expect(declared.some((pair) => pair.fg === path), `${path} has a pair now, so drop it from UNPAIRED`).toBe(false);
    }
  });
});
