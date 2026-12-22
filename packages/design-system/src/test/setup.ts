import './temporal.js';
import '../test-setup.js';
import { afterEach, vi } from 'vitest';
import { resetInputModality } from '../internal/inputModality.js';
import { resetTooltipWarmth } from '../overlay/tooltipWarmth.js';

export { resetMatchMedia, setMatchMedia } from '../test-setup.js';

afterEach(() => {
  // A test that fakes timers and fails, or forgets, can't leave them faked for the tests after it.
  vi.useRealTimers();
  resetTooltipWarmth();
  resetInputModality();
});
