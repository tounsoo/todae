// @vitest-environment node
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCompanyTokens } from './build.ts';
import { exportFigmaVariables, type FigmaRgba, type FigmaVariableAlias, type FigmaVariablesExport } from './emit-figma.ts';
import { resolveEntries } from './resolver.ts';

const tokensDir = join(import.meta.dirname, '../../tokens');
const fernwayResolver = join(import.meta.dirname, '../../../../examples/fernway/tokens/resolver.json');

describe('exportFigmaVariables', () => {
  it('exports Todae core, appearance, density, motion, contract, and buttonVariant collections with modes and aliases', async () => {
    const entries = await resolveEntries(tokensDir);
    const exported = exportFigmaVariables(entries);

    expect(exported.version).toBe(1);
    expect(exported.collections.map((c) => c.name)).toEqual([
      'core',
      'appearance',
      'density',
      'motion',
      'contract',
      'buttonVariant',
    ]);

    const appearance = exported.collections.find((c) => c.name === 'appearance')!;
    expect(appearance.modes.map((m) => m.name)).toEqual(['light', 'dark']);
    expect(appearance.defaultModeId).toBe('mode:appearance:light');

    const density = exported.collections.find((c) => c.name === 'density')!;
    expect(density.modes.map((m) => m.name)).toEqual(['compact', 'comfortable', 'spacious']);
    expect(density.defaultModeId).toBe('mode:density:comfortable');

    const buttonVariant = exported.collections.find((c) => c.name === 'buttonVariant')!;
    expect(buttonVariant.modes.map((m) => m.name)).toEqual(['primary', 'secondary', 'ghost', 'critical']);

    const byId = new Map(exported.variables.map((v) => [v.id, v]));

    const bgCanvas = byId.get('var:color.bg.canvas')!;
    expect(bgCanvas.resolvedType).toBe('COLOR');
    expect(bgCanvas.name).toBe('color/bg/canvas');
    expect(bgCanvas.codeSyntax).toEqual({ WEB: 'var(--todae-color-bg-canvas)' });
    expect(bgCanvas.valuesByMode['mode:appearance:light']).toEqual({ type: 'VARIABLE_ALIAS', id: 'var:color.gray.50' });
    expect(bgCanvas.valuesByMode['mode:appearance:dark']).toEqual({ type: 'VARIABLE_ALIAS', id: 'var:color.gray.950' });

    const scrim = byId.get('var:color.bg.scrim')!;
    const lightScrim = scrim.valuesByMode['mode:appearance:light'] as FigmaRgba;
    const darkScrim = scrim.valuesByMode['mode:appearance:dark'] as FigmaRgba;
    expect(lightScrim.a).toBeGreaterThan(0);
    expect(lightScrim.a).toBeLessThan(1);
    expect(darkScrim.a).toBeGreaterThan(0);
    expect(darkScrim.a).toBeLessThan(1);

    const fontSize2 = byId.get('var:font.size.2')!;
    expect(fontSize2.resolvedType).toBe('FLOAT');
    expect(fontSize2.valuesByMode['mode:core:default']).toBe(14);
    expect(fontSize2.scopes).toEqual(['FONT_SIZE']);

    const borderWidth = byId.get('var:border.width')!;
    expect(borderWidth.valuesByMode['mode:core:default']).toBe(1);
    expect(borderWidth.scopes).toEqual(['STROKE_FLOAT']);

    const fontSans = byId.get('var:font.family.sans')!;
    expect(fontSans.resolvedType).toBe('STRING');
    expect(fontSans.valuesByMode['mode:core:default']).toBe('ui-sans-serif');
    expect(fontSans.scopes).toEqual(['FONT_FAMILY']);

    const buttonBg = byId.get('var:button.bg.default')!;
    expect(buttonBg.variableCollectionId).toBe('collection:buttonVariant');
    expect(buttonBg.codeSyntax).toEqual({ WEB: 'var(--todae-button-bg-default)' });
    expect(buttonBg.valuesByMode['mode:buttonVariant:primary']).toEqual({
      type: 'VARIABLE_ALIAS',
      id: 'var:button.primary.bg.default',
    });
    expect(buttonBg.valuesByMode['mode:buttonVariant:secondary']).toEqual({
      type: 'VARIABLE_ALIAS',
      id: 'var:button.secondary.bg.default',
    });

    for (const variable of exported.variables) {
      for (const value of Object.values(variable.valuesByMode)) {
        if (typeof value === 'object' && value !== null && 'type' in value && (value as FigmaVariableAlias).type === 'VARIABLE_ALIAS') {
          const target = byId.get((value as FigmaVariableAlias).id);
          expect(target, `broken alias ${variable.id} -> ${(value as FigmaVariableAlias).id}`).toBeDefined();
          expect(target?.resolvedType).toBe(variable.resolvedType);
        }
      }
    }

    expect(exported.skipped.some((s) => s.type === 'shadow')).toBe(true);
    expect(exported.skipped.some((s) => s.type === 'cubicBezier')).toBe(true);
    expect(exported.skipped.some((s) => s.path === 'dialog.motion.easing.enter')).toBe(true);
  });

  it('omits figma by default in buildCompanyTokens and exports Fernway company overrides and soft button variant when figma: true', async () => {
    const withoutFigma = await buildCompanyTokens({ resolver: fernwayResolver, base: tokensDir });
    expect(withoutFigma.figma).toBeUndefined();

    const withFigma = await buildCompanyTokens({ resolver: fernwayResolver, base: tokensDir, figma: true });
    expect(withFigma.figma).toBeDefined();
    const parsed = JSON.parse(withFigma.figma!) as FigmaVariablesExport;

    const buttonVariant = parsed.collections.find((c) => c.name === 'buttonVariant')!;
    expect(buttonVariant.modes.map((m) => m.name)).toContain('soft');

    const byId = new Map(parsed.variables.map((v) => [v.id, v]));
    const fontSans = byId.get('var:font.family.sans')!;
    expect(fontSans.valuesByMode['mode:core:default']).toBe('Avenir Next');

    const buttonBg = byId.get('var:button.bg.default')!;
    expect(buttonBg.valuesByMode['mode:buttonVariant:soft']).toEqual({
      type: 'VARIABLE_ALIAS',
      id: 'var:button.soft.bg.default',
    });
    expect(byId.get('var:button.soft.bg.default')).toBeDefined();
  });
});
