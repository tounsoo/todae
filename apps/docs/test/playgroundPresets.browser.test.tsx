import { cleanup, render, screen } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import '@tounsoo/todae/todae.css';
import '../app/globals.css';
import { Playground } from '../components/Playground';
import { Providers } from '../components/Providers';

// The preset cards fade their hover border on Todae's control.motion pair, but a
// pick, by arrow keys or a press, shows at once. Headless Chromium has a fine
// pointer that hovers, so the hover fade is on here.

afterEach(() => cleanup());

const card = (name: string) => screen.getByRole('radio', { name }).closest('.preset') as HTMLElement;

describe('playground preset cards', () => {
  it('fade the hover border on the control motion tokens, and pick at once by keyboard', async () => {
    await page.viewport(1280, 800);
    render(
      <Providers>
        <Playground locale="en" />
      </Providers>,
    );
    const resting = getComputedStyle(card('Porcelain'));
    expect(resting.transitionProperty).toBe('border-color');
    // The stylesheet names the token, so the timing follows a theme's control.motion.
    const rule = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .flatMap((rule) => (rule instanceof CSSMediaRule ? [...rule.cssRules] : [rule]))
      .find((rule) => rule instanceof CSSStyleRule && rule.selectorText === '.preset' && rule.style.transition !== '') as CSSStyleRule | undefined;
    expect(rule?.style.transition).toBe('border-color var(--todae-control-motion-duration) var(--todae-control-motion-easing)');

    // The first preset is picked: no transition while it is.
    expect(getComputedStyle(card('Graphite')).transitionProperty).toBe('none');
    screen.getByRole('radio', { name: 'Graphite' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Porcelain' }).matches(':checked')).toBe(true);
    expect(getComputedStyle(card('Porcelain')).transitionProperty).toBe('none');
  });
});
