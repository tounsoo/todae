// @vitest-environment node
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCompanyTokens } from './build.ts';
import {
  emitFigmaVariables,
  exportFigmaVariables,
  type FigmaRgba,
  type FigmaVariableAlias,
  type FigmaVariablesExport,
} from './emit-figma.ts';
import { resolveEntries } from './resolver.ts';
import type { ResolvedEntry } from './shared.ts';

const tokensDir = join(import.meta.dirname, '../../tokens');
const fernwayResolver = join(import.meta.dirname, '../../../../examples/fernway/tokens/resolver.json');

describe('exportFigmaVariables', () => {
  it('exports Todae collections with modes, aliases, Figma opacity/line-height rules, and hyphenated scopes', async () => {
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

    const transparent = byId.get('var:color.bg.transparent')!;
    expect((transparent.valuesByMode['mode:appearance:light'] as FigmaRgba).a).toBe(0);

    const accentSoft = byId.get('var:color.accent.soft')!;
    const lightSoft = accentSoft.valuesByMode['mode:appearance:light'] as FigmaRgba;
    const darkSoft = accentSoft.valuesByMode['mode:appearance:dark'] as FigmaRgba;
    expect(lightSoft.a).toBe(0.12);
    expect(darkSoft.a).toBe(0.12);
    expect(lightSoft.r).not.toBe(darkSoft.r);

    const opacity8 = byId.get('var:opacity.8')!;
    expect(opacity8.scopes).toEqual(['OPACITY']);
    expect(opacity8.valuesByMode['mode:core:default']).toBe(8);

    const leadingDefault = byId.get('var:font.leading.default')!;
    expect(leadingDefault.scopes).toEqual([]);
    expect(leadingDefault.valuesByMode['mode:core:default']).toBe(1.5);

    const fontSize2 = byId.get('var:font.size.2')!;
    expect(fontSize2.resolvedType).toBe('FLOAT');
    expect(fontSize2.valuesByMode['mode:core:default']).toBe(14);
    expect(fontSize2.scopes).toEqual(['FONT_SIZE']);

    const fontWeightBold = byId.get('var:font.weight.bold')!;
    expect(fontWeightBold.resolvedType).toBe('FLOAT');
    expect(fontWeightBold.scopes).toEqual(['FONT_WEIGHT']);
    expect(fontWeightBold.valuesByMode['mode:core:default']).toBe(600);

    const textTransform = byId.get('var:font.text-transform.default')!;
    expect(textTransform.resolvedType).toBe('STRING');
    expect(textTransform.valuesByMode['mode:core:default']).toBe('none');

    const borderWidth = byId.get('var:border.width')!;
    expect(borderWidth.valuesByMode['mode:core:default']).toBe(1);
    expect(borderWidth.scopes).toEqual(['STROKE_FLOAT']);

    expect(byId.get('var:disclosure.ring-radius')?.scopes).toEqual(['CORNER_RADIUS']);
    expect(byId.get('var:stack.gap-condensed')?.scopes).toEqual(['GAP']);
    expect(byId.get('var:separator.thickness')?.scopes).toEqual(['STROKE_FLOAT']);
    expect(byId.get('var:menu.separator-thickness')?.scopes).toEqual(['STROKE_FLOAT']);
    expect(byId.get('var:button.base.border-width')?.scopes).toEqual(['STROKE_FLOAT']);
    expect(byId.get('var:dialog.max-width')?.scopes).toEqual(['WIDTH_HEIGHT']);
    expect(byId.get('var:menu.min-width')?.scopes).toEqual(['WIDTH_HEIGHT']);
    expect(byId.get('var:field.code.slot.font-size')?.scopes).toEqual(['FONT_SIZE']);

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

    expect(emitFigmaVariables(entries)).toBe(emitFigmaVariables(entries));
  });

  it('disambiguates colliding set-layer and modifier collection names and converts s duration, string fontFamily, and out-of-gamut OKLCH', () => {
    const entries: ResolvedEntry[] = [
      {
        kind: 'set',
        name: 'brandStatic',
        extension: { layer: 'appearance' },
        tokens: [
          {
            path: 'brand.vivid',
            type: 'color',
            value: { colorSpace: 'oklch', components: [0.85, 0.4, 140] },
            ref: null,
            refs: [],
            cssVar: '--todae-brand-vivid',
            cssValue: 'oklch(0.85 0.4 140)',
            layer: 'appearance',
            entry: { kind: 'set', name: 'brandStatic' },
          },
          {
            path: 'brand.slow',
            type: 'duration',
            value: { value: 0.25, unit: 's' },
            ref: null,
            refs: [],
            cssVar: '--todae-brand-slow',
            cssValue: '0.25s',
            layer: 'appearance',
            entry: { kind: 'set', name: 'brandStatic' },
          },
          {
            path: 'brand.font',
            type: 'fontFamily',
            value: 'Inter',
            ref: null,
            refs: [],
            cssVar: '--todae-brand-font',
            cssValue: 'Inter',
            layer: 'appearance',
            entry: { kind: 'set', name: 'brandStatic' },
          },
        ],
      },
      {
        kind: 'modifier',
        name: 'appearance',
        extension: { layer: 'appearance' },
        defaultContext: 'light',
        contexts: new Map([
          [
            'light',
            [
              {
                path: 'color.ink',
                type: 'color',
                value: { colorSpace: 'oklch', components: [0.2, 0, 0] },
                ref: null,
                refs: [],
                cssVar: '--todae-color-ink',
                cssValue: 'oklch(0.2 0 0)',
                layer: 'appearance',
                context: 'light',
                entry: { kind: 'modifier', name: 'appearance' },
              },
            ],
          ],
          [
            'dark',
            [
              {
                path: 'color.ink',
                type: 'color',
                value: { colorSpace: 'oklch', components: [0.95, 0, 0] },
                ref: null,
                refs: [],
                cssVar: '--todae-color-ink',
                cssValue: 'oklch(0.95 0 0)',
                layer: 'appearance',
                context: 'dark',
                entry: { kind: 'modifier', name: 'appearance' },
              },
            ],
          ],
        ]),
      },
    ];

    const exported = exportFigmaVariables(entries);
    const ids = exported.collections.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(exported.collections.map((c) => c.name)).toEqual(['appearance-base', 'appearance']);

    const byId = new Map(exported.variables.map((v) => [v.id, v]));
    const vivid = byId.get('var:brand.vivid')!.valuesByMode['mode:appearance-base:default'] as FigmaRgba;
    expect(vivid.r).toBeGreaterThanOrEqual(0);
    expect(vivid.r).toBeLessThanOrEqual(1);
    expect(vivid.g).toBeGreaterThanOrEqual(0);
    expect(vivid.g).toBeLessThanOrEqual(1);
    expect(vivid.b).toBeGreaterThanOrEqual(0);
    expect(vivid.b).toBeLessThanOrEqual(1);
    expect(vivid.a).toBe(1);

    expect(byId.get('var:brand.slow')!.valuesByMode['mode:appearance-base:default']).toBe(250);
    expect(byId.get('var:brand.font')!.valuesByMode['mode:appearance-base:default']).toBe('Inter');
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

  it('unwinds 2-hop fallback refs without false cycle errors and skips alias slots with mismatched types', () => {
    const entries: ResolvedEntry[] = [
      {
        kind: 'set',
        name: 'core',
        extension: { layer: 'core' },
        tokens: [
          {
            path: 'brand.leaf',
            type: 'dimension',
            value: { value: 12, unit: 'px' },
            ref: null,
            refs: [],
            cssVar: '--todae-brand-leaf',
            cssValue: '12px',
            layer: 'core',
            entry: { kind: 'set', name: 'core' },
          },
          {
            path: 'brand.mid',
            type: 'dimension',
            value: { $ref: '#/brand/leaf/$value' },
            ref: 'brand.leaf',
            refs: [{ path: 'brand.leaf', type: 'dimension', role: 'value' }],
            cssVar: '--todae-brand-mid',
            cssValue: 'var(--todae-brand-leaf)',
            layer: 'core',
            entry: { kind: 'set', name: 'core' },
          },
          {
            path: 'brand.top',
            type: 'textTransform',
            value: { $ref: '#/brand/mid/$value' },
            ref: 'brand.mid',
            refs: [{ path: 'brand.mid', type: 'dimension', role: 'value' }],
            cssVar: '--todae-brand-top',
            cssValue: 'var(--todae-brand-mid)',
            layer: 'core',
            entry: { kind: 'set', name: 'core' },
          },
        ],
      },
      {
        kind: 'modifier',
        name: 'badgeVariant',
        extension: { layer: 'contract', alias: true },
        defaultContext: 'a',
        contexts: new Map([
          [
            'a',
            [
              {
                path: 'badge.a.val',
                type: 'color',
                value: { colorSpace: 'oklch', components: [0.5, 0, 0] },
                ref: null,
                refs: [],
                cssVar: '--todae-badge-a-val',
                cssValue: 'oklch(0.5 0 0)',
                layer: 'contract',
                context: 'a',
                entry: { kind: 'modifier', name: 'badgeVariant', context: 'a' },
              },
            ],
          ],
          [
            'b',
            [
              {
                path: 'badge.b.val',
                type: 'dimension',
                value: { value: 4, unit: 'px' },
                ref: null,
                refs: [],
                cssVar: '--todae-badge-b-val',
                cssValue: '4px',
                layer: 'contract',
                context: 'b',
                entry: { kind: 'modifier', name: 'badgeVariant', context: 'b' },
              },
            ],
          ],
        ]),
      },
    ];

    const exported = exportFigmaVariables(entries);
    const top = exported.variables.find((v) => v.id === 'var:brand.top');
    expect(top?.valuesByMode['mode:core:default']).toBe(12);
    expect(exported.collections.find((c) => c.name === 'badgeVariant')).toBeUndefined();
  });
});
