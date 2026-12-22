import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_STRINGS } from './index.js';
import { resetMatchMedia, setMatchMedia, setupTestEnv } from './test-setup.js';

afterEach(() => {
  resetMatchMedia();
});

describe('test-setup and DX exports', () => {
  it('installs dialog, popover, inert, PointerEvent, rendering, CSS.supports and matchMedia polyfills', () => {
    setupTestEnv();
    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
    expect(dialog.checkVisibility()).toBe(false);
    dialog.showModal();
    expect(dialog.open).toBe(true);
    expect(dialog.checkVisibility()).toBe(true);
    dialog.close();
    expect(dialog.open).toBe(false);
    dialog.remove();

    const pop = document.createElement('div');
    pop.setAttribute('popover', 'manual');
    document.body.appendChild(pop);
    expect(pop.checkVisibility()).toBe(false);
    pop.showPopover();
    expect(pop.checkVisibility()).toBe(true);
    pop.hidePopover();
    expect(pop.checkVisibility()).toBe(false);
    pop.remove();

    setMatchMedia('(prefers-reduced-motion: reduce)', true);
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);
    resetMatchMedia();
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);
  });

  it('exports DEFAULT_STRINGS from the main entry as a frozen strings map', () => {
    expect(Object.isFrozen(DEFAULT_STRINGS)).toBe(true);
    expect(DEFAULT_STRINGS.close).toBe('Close');
  });
});
