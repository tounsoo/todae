import catalog from '@tounsoo/todae/tokens.json';
import resolver from '../../../../packages/design-system/tokens/resolver.json';
import { contractPairs, indexContrastRows, tokenRows, type ContrastIndex, type ContrastPair } from './contrastAudit';

export type ContrastData = {
  pairs: readonly ContrastPair[];
  index: ContrastIndex;
};

let cached: ContrastData | null = null;

export function loadContrastData(): ContrastData {
  if (!cached) {
    cached = {
      pairs: contractPairs(resolver),
      index: indexContrastRows(tokenRows(catalog)),
    };
  }
  return cached;
}
