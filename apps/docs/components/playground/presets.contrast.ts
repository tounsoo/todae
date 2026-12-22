import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ThemeOverride } from '@tounsoo/todae';
import {
  PLAYGROUND_PAIRS,
  bestContrastFix,
  contractPairs,
  formatLightness,
  indexContrastRows,
  pairLc,
  tokenRows,
  type ContrastIndex,
  type ContrastMode,
  type ContrastPair,
} from './contrastAudit';
import { PRESETS } from './presets';

export { PLAYGROUND_PAIRS };

const MODES = ['light', 'dark'] as const;

function failureLine(
  preset: string,
  mode: ContrastMode,
  pair: ContrastPair,
  lc: number,
  overrides: ThemeOverride,
  index: ContrastIndex,
): string {
  const head = `${preset} ${mode}: "${pair.fg}" on "${pair.bg}"${pair.over ? ` over "${pair.over}"` : ''} is Lc ${lc.toFixed(1)}, below ${pair.min}`;
  const fix = bestContrastFix(pair, mode, overrides, index, true);
  if (!fix) return head;
  return `${head}\n    fix: set preset override "${fix.path}" lightness from ${formatLightness(fix.from)} to ${formatLightness(fix.to)} (Lc ${fix.lc.toFixed(1)})`;
}

/** Every preset pair below its contract minimum, in light and dark, with the nearest lightness that passes. */
export function contrastFailures(): { count: number; lines: string[] } {
  const dir = join(import.meta.dirname, '../../../../packages/design-system/tokens');
  const pairs = contractPairs(JSON.parse(readFileSync(join(dir, 'resolver.json'), 'utf8')) as unknown);
  const index = indexContrastRows(tokenRows(JSON.parse(readFileSync(join(dir, 'tokens.generated.json'), 'utf8')) as unknown));
  const lines: string[] = [];
  let count = 0;
  for (const preset of PRESETS) {
    for (const mode of MODES) {
      const overrides = preset[mode];
      for (const pair of pairs) {
        count += 1;
        const lc = pairLc(pair, mode, overrides, index, true);
        if (lc >= pair.min) continue;
        lines.push(failureLine(preset.id, mode, pair, lc, overrides, index));
      }
    }
  }
  return { count, lines };
}
