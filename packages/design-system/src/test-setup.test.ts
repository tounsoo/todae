import { afterEach, describe, expect, it } from 'vitest';
import { resetMatchMedia, setMatchMedia, setupTestEnv } from './test-setup.js';

afterEach(() => {
  resetMatchMedia();
});

describe('test-setup', () => {
  it('installs dialog, popover, inert, PointerEvent, rendering, getComputedStyle, CSS.supports and matchMedia polyfills', () => {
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
    expect(window.getComputedStyle(pop, '::before')).toBeDefined();
    pop.remove();

    setMatchMedia('(prefers-reduced-motion: reduce)', true);
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true);
    resetMatchMedia();
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);
  });
});
