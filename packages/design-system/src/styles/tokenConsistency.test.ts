import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATEGORY_TONES } from '../components/tone.js';

const componentsDir = join(import.meta.dirname, '..', 'components');
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const sheetPaths: [string, string][] = [
  ...readdirSync(componentsDir)
    .filter((file) => file.endsWith('.module.css'))
    .map((file): [string, string] => [file.replace('.module.css', ''), join(componentsDir, file)]),
  ['base', join(import.meta.dirname, 'base.css')],
];
const sheets: Record<string, string> = Object.fromEntries(
  sheetPaths.map(([name, path]) => [name, stripComments(readFileSync(path, 'utf8'))]),
);

describe('token consistency across component styles', () => {
  it('fades the hover colors of the controls the tokens and docs name, and only those', () => {
    const reading = (property: string) =>
      Object.keys(sheets)
        .filter((name) => new RegExp(`var\\(${property}\\)`).test(sheets[name] ?? ''))
        .sort();
    // On by default (decision 0013, 2026-11-07).
    expect(reading('--todae-control-motion-duration')).toEqual(['Button', 'Chip', 'Link', 'Pagination']);
    // Off by default, a brand opts in (2026-11-28).
    const extended = ['Calendar', 'Contents', 'Field', 'Form', 'Mention', 'Nav', 'Splitter', 'Tabs', 'Tree'];
    expect(reading('--todae-control-motion-extended-duration')).toEqual(extended);
    expect(reading('--todae-control-motion-easing')).toEqual([...extended, 'Button', 'Chip', 'Link', 'Pagination'].sort());
    // The published catalog, which the Tokens page and the MCP token tools read.
    const catalog = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'tokens', 'tokens.generated.json'), 'utf8'));
    const token = catalog.tokens.find((entry: { path: string }) => entry.path === 'control.motion.extended.duration');
    expect(token.cssValue).toBe('0ms');
    const architecture = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'ARCHITECTURE.md'), 'utf8');
    // The sentence in the Motion entry that names the token, up to the controls it leaves out.
    const start = architecture.indexOf('`control.motion.extended.duration` (0ms');
    const motion = architecture.slice(start, architecture.indexOf('OptionList and Menu', start));
    expect(start).toBeGreaterThan(-1);
    for (const name of extended) {
      expect({ name, inToken: token.description.includes(name) }).toEqual({ name, inToken: true });
      expect({ name, inArchitecture: motion.includes(name) }).toEqual({ name, inArchitecture: true });
    }
  });

  it('keeps a pressed button on its pressed fill while hovered', () => {
    const css = sheets.Button ?? '';
    const hover = css.indexOf('.root:hover:not(:disabled, [aria-disabled=\'true\'], a:not(:any-link))');
    const pressedHover = css.indexOf(".root[aria-pressed='true']:hover:not(:disabled, [aria-disabled='true'])");
    expect(pressedHover).toBeGreaterThan(hover);
    const rule = css.slice(pressedHover, css.indexOf('}', pressedHover));
    expect(rule).toContain('var(--_button-bg-pressed, var(--todae-button-bg-active))');
    expect(rule).not.toContain('--_button-bg-hover');
  });

  it('draws Prose type from prose font-size tokens', () => {
    const css = sheets.Prose ?? '';
    expect(css).not.toMatch(/--todae-font-size-/);
    expect(css).toContain('font-size: var(--todae-prose-font-size)');
    for (const level of [1, 2, 3, 4, 5, 6]) {
      expect(css).toContain(`font-size: var(--todae-prose-h${level}-font-size)`);
    }
  });

  // revealRing finds a ring on the focused element or an ancestor by itself.
  // A ring drawn on any other element must be marked data-todae-focus-ring
  // where the component renders it; revealRing.browser.test.tsx checks each.
  it('marks every focus ring drawn off the focused element and its ancestors', () => {
    /** The compound selector a complex selector styles: what follows its last combinator. */
    const subject = (selector: string) => {
      let depth = 0;
      let start = 0;
      for (const [i, c] of [...selector].entries()) {
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (depth === 0 && /[\s>+~]/.test(c)) start = i + 1;
      }
      return selector.slice(start);
    };
    const splitList = (list: string) => {
      const parts: string[] = [];
      let depth = 0;
      let start = 0;
      for (const [i, c] of [...list].entries()) {
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (c === ',' && depth === 0) {
          parts.push(list.slice(start, i));
          start = i + 1;
        }
      }
      return [...parts, list.slice(start)].map((part) => part.trim().replace(/\s+/g, ' '));
    };
    const offElement: Record<string, string[]> = {};
    for (const [name, css] of Object.entries(sheets)) {
      for (const [, list = '', body = ''] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (!/\boutline:\s*(?!none\b)/.test(body)) continue;
        for (const selector of splitList(list)) {
          if (selector.includes(':focus') && !subject(selector).includes(':focus')) (offElement[name] ??= []).push(selector);
        }
      }
    }
    expect(offElement).toEqual({
      Field: [
        '.oneTimeCodeInput:focus-visible + .slots',
        '.oneTimeCodeInput:focus-visible + .slots[data-active]',
        '.oneTimeCodeInput:focus-visible + .slots .slot[data-active]',
      ],
      selection: ['.input:focus-visible + .indicator'],
      ColorPicker: ['.axis:focus-visible ~ .thumb'],
      Tree: ['.item:focus-visible > .label'],
      ChipList: ['.more:focus-visible [data-overflow]'],
      BottomSheet: ['.grabber:focus-visible > .pill'],
    });
    const renderedIn: Record<string, string> = {
      Field: 'Field.OneTimeCode',
      selection: 'SelectionControl',
      ColorPicker: 'ColorPicker',
      Tree: 'Tree',
      ChipList: 'ChipList',
      BottomSheet: 'BottomSheet',
    };
    for (const [name, file] of Object.entries(renderedIn)) {
      const source = readFileSync(join(componentsDir, `${file}.tsx`), 'utf8');
      expect({ name, marked: source.includes('data-todae-focus-ring=""') }).toEqual({ name, marked: true });
    }
  });

  it('colors every focus ring token from focus.ring', () => {
    const generated = JSON.parse(readFileSync(join(import.meta.dirname, '../../tokens/tokens.generated.json'), 'utf8')) as {
      tokens: { path: string; ref: string | null }[];
    };
    const rings = generated.tokens.filter((token) => token.path.endsWith('.ring.focus'));
    expect(rings.length).toBeGreaterThan(10);
    for (const { path, ref } of rings) expect({ path, ref }).toEqual({ path, ref: 'focus.ring' });
  });

  it('times every enter and exit from a motion role', () => {
    const generated = JSON.parse(readFileSync(join(import.meta.dirname, '../../tokens/tokens.generated.json'), 'utf8')) as {
      tokens: { path: string; ref: string | null }[];
    };
    const durations = generated.tokens.filter(
      (token) => /\.motion\.duration\.(enter|exit)$/.test(token.path) && !token.path.startsWith('motion.'),
    );
    expect(durations.length).toBeGreaterThan(10);
    for (const { path, ref } of durations) {
      const phase = path.slice(path.lastIndexOf('.') + 1);
      expect({ path, role: new RegExp(`^motion\\.[a-z-]+\\.duration\\.${phase}$`).test(ref ?? '') }).toEqual({ path, role: true });
    }
    const roles = generated.tokens.filter((token) => /^motion\.[a-z-]+\.duration\.(enter|exit)$/.test(token.path));
    expect(roles.length).toBeGreaterThan(5);
    for (const { path, ref } of roles) {
      expect({ path, scale: /^motion\.duration\.[a-z]+$/.test(ref ?? '') }).toEqual({ path, scale: true });
    }
  });

  it('lifts every overlay surface with its own shadow token', () => {
    const surfaces: [string, string][] = [
      ['Dialog', 'dialog'],
      ['BottomSheet', 'sheet'],
      ['Drawer', 'drawer'],
      ['Popover', 'popover'],
      ['Tooltip', 'tooltip'],
      ['Toast', 'toast'],
      ['Field', 'field-picker'],
    ];
    for (const [name, token] of surfaces) {
      expect({ name, reads: sheets[name]!.includes(`box-shadow: var(--todae-${token}-shadow);`) }).toEqual({ name, reads: true });
    }
  });

  it('keeps overrides of the tokens a component used to read reaching it', () => {
    const tokensCss = readFileSync(join(import.meta.dirname, 'tokens.generated.css'), 'utf8');
    const pairs = [
      ['field-picker-bg', 'popover-bg'],
      ['field-picker-fg', 'popover-fg'],
      ['field-picker-border', 'popover-border'],
      ['field-picker-radius', 'popover-radius'],
      ['field-picker-padding-x', 'popover-padding-x'],
      ['field-picker-padding-y', 'popover-padding-y'],
      ['field-picker-max-height', 'popover-max-height'],
      ['field-picker-shadow', 'popover-shadow'],
      ['sheet-shadow', 'dialog-shadow'],
      ['drawer-shadow', 'dialog-shadow'],
      ['drawer-gap', 'dialog-gap'],
      ['sheet-title-font-size', 'dialog-title-font-size'],
      ['sheet-title-font-weight', 'dialog-title-font-weight'],
      ['drawer-title-font-size', 'dialog-title-font-size'],
      ['drawer-title-font-weight', 'dialog-title-font-weight'],
    ];
    for (const [token, previous] of pairs) {
      expect(tokensCss).toContain(`--todae-${token}: var(--_todae-${token}, var(--todae-${previous}));`);
    }
  });

  it('styles every tone a component takes, from tokens that exist', () => {
    const tokensCss = readFileSync(join(import.meta.dirname, 'tokens.generated.css'), 'utf8');
    const status = ['info', 'success', 'warning', 'critical'];
    const toned: [sheet: string, tones: readonly string[], parts: string[]][] = [
      ['Badge', [...status, ...CATEGORY_TONES], ['fg', 'bg', 'border']],
      ['Chip', [...status, ...CATEGORY_TONES], ['fg', 'bg', 'border']],
      ['Avatar', CATEGORY_TONES, ['fg', 'bg']],
      ['Alert', status, ['fg', 'bg', 'border']],
      ['Toast', status, ['fg', 'bg', 'border']],
    ];
    for (const [sheet, tones, parts] of toned) {
      const root = sheet.toLowerCase();
      for (const tone of tones) {
        expect({ sheet, tone, styled: sheets[sheet]?.includes(`.root[data-tone='${tone}']`) }).toEqual({ sheet, tone, styled: true });
        for (const part of parts) expect(tokensCss).toContain(`--todae-${root}-${tone}-${part}:`);
      }
    }
  });
});
