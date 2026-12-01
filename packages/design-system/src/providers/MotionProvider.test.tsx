import { cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { MotionProvider, useMotion, type Motion, type Motions } from './MotionProvider.js';
import { ThemeProvider } from './ThemeProvider.js';
import { parseThemeValue, themeOverrideStyle, themeValueCss } from './themeOverride.js';

afterEach(cleanup);

function MotionLabel() {
  return <span>{useMotion()}</span>;
}

describe('MotionProvider', () => {
  it('writes data-motion and exposes the hook', () => {
    render(
      <MotionProvider motion="snappy" data-testid="outer">
        <MotionLabel />
      </MotionProvider>,
    );
    expect(screen.getByTestId('outer').getAttribute('data-motion')).toBe('snappy');
    expect(screen.getByText('snappy')).toBeTruthy();
  });

  it('defaults the outermost provider to standard, and a nested one to the enclosing preset', () => {
    render(
      <MotionProvider data-testid="outer">
        <MotionProvider motion="calm" data-testid="middle">
          <MotionProvider data-testid="inner">
            <MotionLabel />
          </MotionProvider>
        </MotionProvider>
      </MotionProvider>,
    );
    expect(screen.getByTestId('outer').getAttribute('data-motion')).toBe('standard');
    expect(screen.getByTestId('middle').getAttribute('data-motion')).toBe('calm');
    expect(screen.getByTestId('inner').getAttribute('data-motion')).toBe('calm');
    expect(screen.getByText('calm')).toBeTruthy();
  });

  it('reads standard outside any provider', () => {
    render(<MotionLabel />);
    expect(screen.getByText('standard')).toBeTruthy();
  });

  it('server-renders the attribute, so CSS picks the preset before hydration', () => {
    const html = renderToString(
      <MotionProvider motion="expressive">
        <MotionLabel />
      </MotionProvider>,
    );
    expect(html).toContain('data-motion="expressive"');
    expect(html).toContain('>expressive<');
  });

  it('derives Motion from the Motions interface companies can augment', () => {
    expectTypeOf<Motion>().toEqualTypeOf<keyof Motions>();
    expectTypeOf<Motion>().toEqualTypeOf<'standard' | 'snappy' | 'expressive' | 'calm'>();
  });
});

describe('spring overrides', () => {
  const spring = { points: [0, 0.8, 1.06, 1] } as const;

  it('writes a spring on an easing key as CSS linear(), behind the reduced-motion switch', () => {
    expect(themeOverrideStyle({ 'popover.motion.easing.enter': spring })).toEqual({
      '--todae-popover-motion-easing-enter': 'var(--_todae--spring-reduced, linear(0, 0.8, 1.06, 1))',
    });
    expect(themeOverrideStyle({ 'brand.ease': spring }, { 'brand.ease': 'linearEasing' })).toEqual({
      '--todae-brand-ease': 'var(--_todae--spring-reduced, linear(0, 0.8, 1.06, 1))',
    });
  });

  it('rejects a spring that does not start at 0 and end at 1, or is not finite points', () => {
    for (const bad of [{ points: [0.1, 1] }, { points: [0, 0.9] }, { points: [0] }, { points: [0, Number.NaN, 1] }, { points: [0, 1], x: 1 }]) {
      expect(() => themeOverrideStyle({ 'popover.motion.easing.enter': bad as never }), JSON.stringify(bad)).toThrow(/Invalid theme override value/);
    }
    // A linearEasing key takes only a spring.
    expect(() => themeOverrideStyle({ 'brand.ease': [0.2, 0.8, 0.2, 1] }, { 'brand.ease': 'linearEasing' })).toThrow(/Invalid theme override value/);
  });

  it('keeps the plain enter curve itself a cubicBezier, since reduced motion falls back to it', () => {
    expect(() => themeOverrideStyle({ 'motion.easing.enter': spring })).toThrow(/Invalid theme override value/);
  });

  it('writes a spring as CSS only for a curve key that takes one', () => {
    expect(themeValueCss('popover.motion.easing.enter', spring)).toBe('linear(0, 0.8, 1.06, 1)');
    expect(themeValueCss('color.fg.default', spring)).toBe('');
    expect(themeValueCss('motion.duration.fast', spring)).toBe('');
    expect(themeValueCss('motion.easing.enter', spring)).toBe('');
  });

  it('parses linear() text', () => {
    expect(parseThemeValue('popover.motion.easing.enter', 'linear(0, 0.8, 1.06, 1)')).toEqual(spring);
    expect(parseThemeValue('popover.motion.easing.enter', 'linear(0.2, 1)')).toBeNull();
  });

  it('writes a spring behind the reduced-motion switch, which the stylesheet sets, so no script reads the setting', () => {
    expect(themeOverrideStyle({ 'popover.motion.easing.enter': spring, 'popover.motion.easing.exit': [0.4, 0, 1, 1] })).toEqual({
      '--todae-popover-motion-easing-enter': 'var(--_todae--spring-reduced, linear(0, 0.8, 1.06, 1))',
      '--todae-popover-motion-easing-exit': 'cubic-bezier(0.4, 0, 1, 1)',
    });
  });

  it('never asks the browser for the reduced-motion setting in ThemeProvider', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia');
    try {
      render(<ThemeProvider data-testid="theme" appearance="light" overrides={{ 'popover.motion.easing.enter': spring }} />);
      const style = screen.getByTestId('theme').style;
      expect(style.getPropertyValue('--todae-popover-motion-easing-enter')).toBe('var(--_todae--spring-reduced, linear(0, 0.8, 1.06, 1))');
      expect(style.getPropertyValue('--_todae-popover-motion-easing-enter')).toBe('var(--_todae--spring-reduced, linear(0, 0.8, 1.06, 1))');
      expect(matchMedia.mock.calls.filter(([query]) => query.includes('reduced-motion'))).toEqual([]);
    } finally {
      matchMedia.mockRestore();
    }
  });

  it('server-renders the same switch, so reduced motion holds before hydration and with no script', () => {
    const html = renderToString(<ThemeProvider overrides={{ 'popover.motion.easing.enter': spring }} />);
    expect(html).toContain('--todae-popover-motion-easing-enter:var(--_todae--spring-reduced, linear(0, 0.8, 1.06, 1))');
  });
});
