import schema from '@tounsoo/todae/schema/components.json';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS_ORIGIN } from '../origin';
import { docsUrlFor, listPages, loadPages, missingWhenNote, parseWhen } from './mdx';
import { listComponentMeta } from './meta';
import { getRecipe } from './recipes';
import { getComponent, getDocsPage, listComponents, whenToUse } from './tools';

const jsonNames = schema.components.map((row) => row.name);

describe('docs mcp tools', () => {
  it('lists every components.json name', () => {
    const listed = listComponents();
    expect(listed.components.map((row) => row.name)).toEqual(jsonNames);
    expect(listed.count).toBe(jsonNames.length);
    expect(listed.source).toBe('todae-docs');
  });

  it('shows Popover role and keeps the one-line when-to-use rule', () => {
    const popover = getComponent('Popover.Root');
    expect(popover.props).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'role', type: '"dialog"', required: false })]),
    );
    expect(whenToUse('Popover').whenToUse).toContain('No focus trap');
  });

  it('returns Dialog props equal to the schema', () => {
    const dialog = schema.components.find((row) => row.name === 'Dialog.Root');
    const result = getComponent('dialog.root');
    expect(result.props).toEqual(dialog?.props);
    expect(result.docsUrl).toBe(`${DOCS_ORIGIN}/dialog`);
    expect(result.source).toBe('todae-docs');
  });

  it('resolves every compound as a namespace with a Root part', () => {
    for (const [name, slug] of [
      ['Dialog', 'dialog'],
      ['BottomSheet', 'bottomsheet'],
      ['OptionList', 'optionlist'],
      ['Popover', 'popover'],
      ['Tooltip', 'tooltip'],
      ['Chip', 'chip'],
      ['ChipList', 'chip-list'],
      ['RadioGroup', 'radio'],
      ['Menu', 'menu'],
      ['Tabs', 'tabs'],
    ] as const) {
      const result = getComponent(name);
      expect(result).toMatchObject({ name, namespace: true, docsUrl: `${DOCS_ORIGIN}/${slug}` });
      expect(result.parts.map((part) => part.name)).toContain(`${name}.Root`);
      expect(whenToUse(`${name}.Root`)).toMatchObject({ status: 'present' });
      expect(whenToUse(`${name}.Root`)).not.toHaveProperty('scope');
    }
    expect(getComponent('Button').parts.map((part) => part.name)).toContain('Button.Group');
    for (const old of ['Option', 'Radio', 'ButtonGroup', 'ChipOverflow', 'Chip.Overflow', 'Code.Block']) {
      expect(jsonNames).not.toContain(old);
    }
  });

  it('returns Field.* for the Field namespace', () => {
    const result = getComponent('Field');
    expect(result).toMatchObject({
      name: 'Field',
      namespace: true,
      description: null,
      props: [],
      docsUrl: `${DOCS_ORIGIN}/field`,
    });
    expect(result.parts.map((part) => part.name)).toEqual(jsonNames.filter((name) => name.startsWith('Field.')));
  });

  it('returns the OptionList when-to-use section from MDX', () => {
    const mdx = readFileSync(join(process.cwd(), 'app/(en)/optionlist/page.mdx'), 'utf8');
    const body = mdx.split('## When to use\n')[1]?.split('\n## ')[0]?.trim().replaceAll('](/', `](${DOCS_ORIGIN}/`);
    const line = (prefix: string) => body?.split('\n').find((item) => item.startsWith(prefix))?.slice(prefix.length).trim();
    const result = whenToUse('OptionList');
    expect(result).toMatchObject({
      status: 'present',
      whenToUse: line('**When:**'),
      whenNotToUse: line('**When not:**'),
      docsUrl: `${DOCS_ORIGIN}/optionlist`,
      section: 'When to use',
      source: 'todae-docs',
    });
    if (!result.nav) throw new Error('missing nav');
    expect(result.nav.what).toBe('when-to-use');
    expect(result.nav.next.length).toBeGreaterThan(0);
    const part = whenToUse('OptionList.Option');
    expect(part).toMatchObject({ status: 'present', whenToUse: line('**When:**'), scope: 'page' });
  });

  it('reports own copy separately from inherited page copy', () => {
    const listed = Object.fromEntries(listComponents().components.map((row) => [row.name, row]));
    expect(listed['BottomSheet.Root']).toMatchObject({ hasWhenToUse: true });
    expect(listed['BottomSheet.Root']).not.toHaveProperty('scope');
    expect(listed['BottomSheet.Title']).toMatchObject({ hasWhenToUse: false, scope: 'page' });
    expect(listed['BottomSheet.Close']).toMatchObject({ hasWhenToUse: false, scope: 'page' });
    expect(listed['BottomSheet.Grabber']).toMatchObject({ hasWhenToUse: false, scope: 'page' });
    expect(listed.useSheetPresentation).toMatchObject({ hasWhenToUse: true });
    expect(listed.useSheetPresentation).not.toHaveProperty('scope');
    expect(listed.useTooltip).toMatchObject({ hasWhenToUse: true });
    expect(listed.useTooltip).not.toHaveProperty('scope');
    expect(listed.usePopover).toMatchObject({ hasWhenToUse: true });
    expect(listed.usePopover).not.toHaveProperty('scope');
    expect(listed['OptionList.Option']).toMatchObject({ hasWhenToUse: false, scope: 'page' });
    expect(listed['Field.Root']).toMatchObject({ hasWhenToUse: true });
    expect(listed['Field.Root']).not.toHaveProperty('scope');
    expect(listed.useCombobox).toMatchObject({ hasWhenToUse: true });
    expect(listed.useCombobox).not.toHaveProperty('scope');
    expect(listed['RadioGroup.Root']).toMatchObject({ hasWhenToUse: true });
    expect(listed['RadioGroup.Root']).not.toHaveProperty('scope');
    expect(listed['RadioGroup.Item']).toMatchObject({ hasWhenToUse: true });
    expect(listed['RadioGroup.Item']).not.toHaveProperty('scope');

    const sheet = whenToUse('BottomSheet');
    const part = whenToUse('BottomSheet.Title');
    expect(part).toMatchObject({ status: 'present', scope: 'page', whenToUse: sheet.whenToUse });
    expect(whenToUse('BottomSheet.Footer')).toMatchObject({
      status: 'present',
      scope: 'page',
      whenToUse: sheet.whenToUse,
      docsUrl: `${DOCS_ORIGIN}/bottomsheet`,
    });
    const dialog = whenToUse('Dialog');
    expect(whenToUse('Dialog.Body')).toMatchObject({
      status: 'present',
      scope: 'page',
      whenToUse: dialog.whenToUse,
      docsUrl: `${DOCS_ORIGIN}/dialog`,
    });
    const hook = whenToUse('useSheetPresentation');
    const combobox = whenToUse('useCombobox');
    expect(hook).toMatchObject({
      status: 'present',
      whenToUse: 'Choose popover or sheet at runtime: coarse pointer or width under 640px (by default) → sheet. SSR and first paint are popover. `forced` overrides.',
      whenNotToUse: `Always a centered modal → Dialog. Always a sheet → BottomSheet alone. Desktop-only anchored overlay → [usePopover](${DOCS_ORIGIN}/utilities/use-popover) alone.`,
    });
    expect(hook).not.toHaveProperty('scope');
    expect(combobox).toMatchObject({ status: 'present' });
    expect(combobox).not.toHaveProperty('scope');
    // A hook that reads a provider is documented with that provider, and a hook that only serves
    // another hook is documented with that hook.
    const providerHooks: Record<string, string> = {
      useAppearance: 'tokens',
      useDensity: 'tokens',
      useMotion: 'tokens',
      useStrings: 'utilities/strings-provider',
      useGlyphs: 'utilities/glyphs-provider',
      useReorderGroup: 'utilities/use-reorder',
      useLaneDragState: 'utilities/use-lane-drag',
    };
    for (const [name, slug] of Object.entries(providerHooks)) {
      expect(getComponent(name).docsUrl, name).toBe(`${DOCS_ORIGIN}/${slug}`);
    }
    // Every other hook in the schema has its own page under Utilities, slugged from its name.
    const hooks = listComponents().components.filter((row) => /^use[A-Z]/.test(row.name) && !(row.name in providerHooks));
    expect(hooks.map((row) => row.name)).toEqual(expect.arrayContaining(['useAnnouncer', 'useChipField', 'useChipList', 'useCombobox', 'useControlledState', 'usePopover', 'useSheetPresentation', 'useTooltip']));
    for (const { name } of hooks) {
      const slug = name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
      expect(getComponent(name).docsUrl, name).toBe(`${DOCS_ORIGIN}/utilities/${slug}`);
      const copy = whenToUse(name);
      expect(copy, name).toMatchObject({ status: 'present' });
      expect(copy, name).not.toHaveProperty('scope');
    }
    const popoverNot = whenToUse('usePopover').whenNotToUse;
    expect(popoverNot).toContain(`[Menu](${DOCS_ORIGIN}/menu)`);
    expect(popoverNot).toContain('BottomSheet');
    expect(whenToUse('useCombobox').whenNotToUse).toContain('Exporting `Combobox.*` chrome (forbidden)');
    expect(getComponent('useField').docsUrl).toBe(`${DOCS_ORIGIN}/utilities/use-field`);
    expect(getComponent('useRovingFocus').docsUrl).toBe(`${DOCS_ORIGIN}/utilities/use-roving-focus`);
    expect(whenToUse('useField')).toMatchObject({ status: 'present' });
    expect(whenToUse('RadioGroup')).toMatchObject({ status: 'present' });
    expect(whenToUse('RadioGroup')).not.toHaveProperty('scope');
    expect(hook.whenToUse).not.toBe(combobox.whenToUse);
  });

  it('prefers a name subsection over page-level copy', () => {
    const mdx = `
## When to use

**When:** Page copy for the combobox.

**When not:** Not this hook.

### useSheetPresentation

**When:** Own sheet hook copy.
**When not:** Not the page sentence.

## Props
`;
    expect(parseWhen(mdx, 'useSheetPresentation')).toEqual({
      whenToUse: 'Own sheet hook copy.',
      whenNotToUse: 'Not the page sentence.',
      shared: false,
    });
    expect(parseWhen(mdx, 'Combobox')).toMatchObject({ whenToUse: 'Page copy for the combobox.', shared: true });
  });

  it('resolves providers from the tokens page subsections', () => {
    expect(whenToUse('ThemeProvider')).toMatchObject({
      status: 'present',
      whenToUse:
        "Set appearance (system / light / dark) for a subtree via `data-appearance`; a nested provider overrides it, or keeps the enclosing one's when it sets none. `overrides` for allowlisted token paths only.",
      whenNotToUse:
        'Spacing density → DensityProvider. Raw CSS or unknown token keys (rejected).',
      docsUrl: `${DOCS_ORIGIN}/tokens`,
      section: 'When to use',
      source: 'todae-docs',
    });
    expect(whenToUse('DensityProvider')).toMatchObject({
      status: 'present',
      whenToUse:
        "Set spacing density (compact / comfortable / spacious) for a subtree via `data-density`; a nested provider with none keeps the enclosing one's. Spacing only.",
      whenNotToUse: 'Color or light / dark → ThemeProvider. Type size → the `font.size.*` tokens.',
      docsUrl: `${DOCS_ORIGIN}/tokens`,
    });
    const listed = Object.fromEntries(listComponents().components.map((row) => [row.name, row]));
    expect(listed.ThemeProvider).toMatchObject({ hasWhenToUse: true, docsUrl: `${DOCS_ORIGIN}/tokens` });
    expect(listed.DensityProvider).toMatchObject({ hasWhenToUse: true });
    expect(listed.ThemeProvider).not.toHaveProperty('scope');
    const tokensMdx = readFileSync(join(process.cwd(), 'app/(en)/tokens/page.mdx'), 'utf8');
    const whenBody = tokensMdx.split('## When to use\n')[1]?.split('\n## ')[0] ?? '';
    expect(whenBody).not.toContain('TokensCatalog');

    const tokens = `
# Tokens

## When to use

**When:** Page-level token copy that providers must not inherit.

### ThemeProvider

**When:** Wrap the app once so contract vars exist.
**When not:** Per-control color props.

### DensityProvider

**When:** Set compact or comfortable for a subtree.
`;
    expect(parseWhen(tokens, 'ThemeProvider')).toEqual({
      whenToUse: 'Wrap the app once so contract vars exist.',
      whenNotToUse: 'Per-control color props.',
      shared: false,
    });
    expect(parseWhen(tokens, 'DensityProvider')).toMatchObject({
      whenToUse: 'Set compact or comfortable for a subtree.',
      shared: false,
    });
    expect(parseWhen('## When to use\n\n**When:** Page-level only.\n', 'ThemeProvider')).toBeNull();
  });

  it('reports Dialog own copy and Field page-level gap', () => {
    expect(whenToUse('Dialog')).toMatchObject({
      status: 'present',
      whenToUse:
        'Centered modal task or confirm (native `<dialog>`, controlled `open` or uncontrolled `defaultOpen`). Name via `Dialog.Title` or `aria-label`. Escape + backdrop dismiss by default. `role="alertdialog"` for a confirm that interrupts to ask for a response, such as before a destructive action.',
      whenNotToUse:
        'Mobile picker from the bottom → BottomSheet. Full-height side panel → Drawer. Non-modal anchored panel → Popover. Short hint → Tooltip. Needs to become a sheet on mobile (Dialog never morphs).',
    });
    expect(whenToUse('Dialog')).not.toHaveProperty('scope');
    expect(whenToUse('Field.Textarea')).toMatchObject({
      status: 'present',
      docsUrl: `${DOCS_ORIGIN}/field/textarea`,
      section: 'When to use',
      whenToUse:
        'Multi-line free text such as notes, messages or descriptions. `rows` sets the starting height, and `autoGrow` grows it up to `maxRows` with CSS only.',
      whenNotToUse:
        'Single-line values, use `Field.TextInput`. Separate tags or tokens, use `Field.ChipInput`. Rich text or formatting, not shipped.',
    });
    expect(whenToUse('Field.Textarea')).not.toHaveProperty('scope');
    expect(whenToUse('Field.Counter')).toMatchObject({
      status: 'present',
      whenToUse:
        'Show a live character count for a `Field.TextInput` or `Field.Textarea`, as `n / max` when `maxLength` is set and `n` otherwise.',
      whenNotToUse:
        'For a hard limit with no visible count, set `maxLength` alone, and skip it on short fixed-length values like codes or PINs.',
    });
    expect(JSON.stringify(whenToUse('Field.Counter'))).not.toContain('Footer');
    expect(whenToUse('Field')).toMatchObject({
      status: 'missing',
      docsUrl: `${DOCS_ORIGIN}/field`,
      note: "'When to use' on /field has no page-level copy; see its parts",
    });
    expect(missingWhenNote('# Dialog\n\n## Props\n', 'dialog')).toBe("No 'When to use' section on /dialog. Not inferred.");
  });

  it('gives every listed name own copy or a parent page to inherit', () => {
    const gaps = listComponents().components.filter((row) => !row.hasWhenToUse && row.scope !== 'page');
    expect(gaps.map((row) => row.name)).toEqual([]);
    const own = [
      'BottomSheet.Root',
      'Checkbox.Root',
      'Field.Affix',
      'Field.ChipInput',
      'Field.Counter',
      'Field.Icon',
      'Field.Root',
      'Field.Row',
      'Field.TextInput',
      'Field.Textarea',
      'OptionList.Root',
      'Popover.Root',
      'RadioGroup.Item',
      'RadioGroup.Root',
      'Switch.Root',
      'Tooltip.Root',
      'useCombobox',
      'Button.Icon',
      'Button.Root',
      'Button.Group',
      'Chip.Root',
      'DensityProvider',
      'Description.Root',
      'Dialog.Root',
      'ErrorMessage.Root',
      'Label.Root',
      'Stack.Root',
      'Text.Root',
      'ThemeProvider',
      'useChipField',
      'useChipList',
      'useSheetPresentation',
    ];
    const listed = Object.fromEntries(listComponents().components.map((row) => [row.name, row]));
    for (const name of own) {
      expect(listed[name]).toMatchObject({ hasWhenToUse: true });
      expect(listed[name]).not.toHaveProperty('scope');
    }
  });

  it('reads #24-style when lines and Field subsections', () => {
    const field = `
## When to use

### Field.Root

**When:** Shared field chrome for one text or chip input — focus ring, disabled/invalid, density. Value lives on the input part.
**When not:** Selection controls (Checkbox / Radio / Switch). Overlay triggers that are buttons. Nesting another compound root inside.

### Field.TextInput

**When:** Single-line typed value inside \`Field.Root\` (text / search / email / url / tel / password).

**When not:** Multi-value tokens → \`Field.ChipInput\`. Multi-line → Textarea (not shipped). Standalone without Root.

## Props
`;
    expect(parseWhen(field, 'Field.TextInput')).toEqual({
      whenToUse: 'Single-line typed value inside `Field.Root` (text / search / email / url / tel / password).',
      whenNotToUse: 'Multi-value tokens → `Field.ChipInput`. Multi-line → Textarea (not shipped). Standalone without Root.',
      shared: false,
    });
    expect(parseWhen(field, 'Field.Root')).toMatchObject({
      whenToUse: 'Shared field chrome for one text or chip input — focus ring, disabled/invalid, density. Value lives on the input part.',
      whenNotToUse: 'Selection controls (Checkbox / Radio / Switch). Overlay triggers that are buttons. Nesting another compound root inside.',
    });
    expect(parseWhen(field, 'Field.Label')).toBeNull();

    const tooltip = `
## When to use

**When:** Short hint for a control (icon-only name, truncated label). Use \`useTooltip\` + surface-only \`Tooltip\`. Default tip is text-only (\`role="tooltip"\`). Button sugar tips icon-only / overflow labels.

**When not:** Links inside the tip → \`useTooltip({ interactive: true })\` (non-modal tip dialog; links only). Menus or other actions → Popover. Long help → Description. Modal tasks → Dialog.

## Props
`;
    expect(parseWhen(tooltip, 'Tooltip')).toEqual({
      whenToUse:
        'Short hint for a control (icon-only name, truncated label). Use `useTooltip` + surface-only `Tooltip`. Default tip is text-only (`role="tooltip"`). Button sugar tips icon-only / overflow labels.',
      whenNotToUse:
        'Links inside the tip → `useTooltip({ interactive: true })` (non-modal tip dialog; links only). Menus or other actions → Popover. Long help → Description. Modal tasks → Dialog.',
      shared: true,
    });
    expect(parseWhen('# Tooltip\n\n## Props\n', 'Tooltip')).toBeNull();
    expect(parseWhen('## When to use\n\nStay.\n\n## When not to use\n\nLeave.\n', 'Tooltip')).toMatchObject({
      whenToUse: 'Stay.',
      whenNotToUse: 'Leave.',
    });
  });

  it('ignores headings and markers inside code fences', () => {
    const fenced = [
      '# Tooltip',
      '',
      '```md',
      '## When to use',
      '',
      '**When:** Fenced.',
      '```',
      '',
      '## When to use',
      '',
      '**When:** Real.',
      '',
      '~~~~mdx',
      '## Props',
      '### Tooltip',
      '~~~',
      '**When not:** Still fenced.',
      '~~~~',
      '',
      '**When not:** Real not.',
      '',
      '## Props',
    ].join('\n');
    expect(parseWhen(fenced, 'Tooltip')).toEqual({ whenToUse: 'Real.', whenNotToUse: 'Real not.', shared: true });
    expect(parseWhen('```\n## When to use\n\n**When:** Fenced.\n```\n', 'Tooltip')).toBeNull();
    // A heading inside a JSX element is the element's content, not a section.
    expect(parseWhen('<Example>\n\n## When to use\n\n**When:** Demo.\n\n</Example>\n', 'Tooltip')).toBeNull();
    // MDX has no indented code, so a fence indented four spaces still opens one.
    expect(parseWhen('Intro.\n\n    ```md\n## When to use\n\n**When:** Fenced.\n    ```\n\n## Props\n', 'Tooltip')).toBeNull();
    // Adjacent marker lines of one paragraph each give their own line.
    expect(parseWhen('## When to use\n\n**When:** A.\n**When not:** B.\n', 'Tooltip')).toMatchObject({ whenToUse: 'A.', whenNotToUse: 'B.' });
    // A fence left open runs to the end of the page.
    expect(parseWhen('```\n## When to use\n\n**When:** Fenced.\n', 'Tooltip')).toBeNull();
    // An opener whose info string has a backtick is inline code, not a fence.
    expect(parseWhen('``` a ` b\n\n## When to use\n\n**When:** Real.\n', 'Tooltip')).toMatchObject({ whenToUse: 'Real.' });
  });

  it('reads When headings with CRLF and extra space after the hashes', () => {
    const crlf = ['## When to use', '', '**When:** Real.', '', '**When not:** Real not.'].join('\r\n');
    expect(parseWhen(crlf, 'Tooltip')).toMatchObject({ whenToUse: 'Real.', whenNotToUse: 'Real not.' });
    expect(parseWhen('##  When to use\n\n**When:** Spaced.\n', 'Tooltip')).toMatchObject({ whenToUse: 'Spaced.' });
    expect(parseWhen('##\tWhen to use\n\n**When:** Tabbed.\n', 'Tooltip')).toMatchObject({ whenToUse: 'Tabbed.' });
  });

  it('lists the other components when one page does not parse', () => {
    const page = listPages().find((item) => item.slug === 'dialog');
    if (page == null) throw new Error('missing dialog page');
    const markdown = page.markdown;
    expect(listComponents().components.find((row) => row.name === 'Dialog.Root')?.hasWhenToUse).toBe(true);
    page.markdown = `${markdown}\n<Button>`;
    try {
      const listed = listComponents();
      expect(listed.components.map((row) => row.name)).toEqual(jsonNames);
      expect(listed.count).toBe(jsonNames.length);
      expect(listed.components.find((row) => row.name === 'Dialog.Root')?.hasWhenToUse).toBe(false);
      expect(listed.components.find((row) => row.name === 'Tooltip.Root')?.hasWhenToUse).toBe(true);
      expect(whenToUse('Dialog.Root')).toMatchObject({ status: 'missing', whenToUse: null, whenNotToUse: null });
    } finally {
      page.markdown = markdown;
    }
  });

  it('tells an agent Tooltip is no place for what a touch user needs', () => {
    expect(whenToUse('Tooltip.Root').whenNotToUse).toContain('a tap opens no tip');
  });

  it('errors on an unknown name', () => {
    expect(() => getComponent('Nope')).toThrow('Unknown component "Nope". Call list_components.');
    expect(() => whenToUse('Nope')).toThrow('Unknown component "Nope". Call list_components.');
  });

  it('does not inherit a parent page for unknown dotted names', () => {
    for (const name of ['Dialog.Nope', 'Foo.Bar']) {
      const message = `Unknown component "${name}". Call list_components.`;
      expect(() => whenToUse(name)).toThrow(message);
      expect(() => getComponent(name)).toThrow(message);
    }
  });

  it('rejects path-like names before any page lookup', () => {
    for (const name of [
      '../field',
      '../x',
      'recipes/../x',
      'Dialog/../../etc',
      '/',
      '/etc/passwd',
      '/recipes/chip-list',
      'recipes/chip-list',
      '../package',
      'Dialog.Body%2F..',
      '',
      'Dialog.Body\n',
      'a/b',
    ]) {
      const message = `Unknown component "${name}". Call list_components.`;
      expect(() => whenToUse(name)).toThrow(message);
      expect(() => getComponent(name)).toThrow(message);
    }
  });

  it('reads nested recipe pages and skips symlinks that leave app/', () => {
    const root = mkdtempSync(join(tmpdir(), 'todae-pages-'));
    const app = join(root, 'app');
    const outside = join(root, 'outside');
    try {
      mkdirSync(join(app, 'recipes', 'chip-list'), { recursive: true });
      mkdirSync(join(app, 'field'), { recursive: true });
      mkdirSync(join(outside, 'secret'), { recursive: true });
      writeFileSync(join(app, 'field', 'page.mdx'), '# Field\n');
      writeFileSync(
        join(app, 'recipes', 'chip-list', 'page.mdx'),
        '# Chip list with overflow\n\n<PropsTable name="useChipList" />\n',
      );
      writeFileSync(join(outside, 'secret', 'page.mdx'), '# Secret\n');
      symlinkSync(outside, join(app, 'linked'));
      symlinkSync(join(root, 'outside'), join(app, 'recipes', 'escape'));
      symlinkSync(join(outside, 'secret', 'page.mdx'), join(app, 'recipes', 'page.mdx'));
      const pages = loadPages(app);
      expect(pages.map((page) => page.slug).sort()).toEqual(['field', 'recipes/chip-list']);
      expect(pages.some((page) => page.markdown.includes('Secret'))).toBe(false);
      expect(pages.find((page) => page.slug === 'recipes/chip-list')?.props).toEqual(['useChipList']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('gives each props table one page, so a name has one docs URL', () => {
    const owners = new Map<string, string[]>();
    for (const page of loadPages(join(process.cwd(), 'app', '(en)'))) {
      for (const name of page.props) owners.set(name, [...(owners.get(name) ?? []), page.slug]);
    }
    expect([...owners].filter(([, slugs]) => slugs.length > 1)).toEqual([]);
  });

  it('gives useChipList its own utility page and ChipList its component page', () => {
    const names = listComponents().components.map((row) => row.name);
    expect(names).toContain('useChipList');
    expect(whenToUse('ChipList.Root')).toMatchObject({
      status: 'present',
      docsUrl: `${DOCS_ORIGIN}/chip-list`,
    });
    const result = whenToUse('useChipList');
    expect(result).toMatchObject({
      status: 'present',
      docsUrl: `${DOCS_ORIGIN}/utilities/use-chip-list`,
    });
    expect(result).not.toHaveProperty('scope');
    expect(result.whenToUse).toContain('maxRows');
    expect(result.whenNotToUse).not.toMatch(/not reachable/);
    expect(result.whenNotToUse).not.toMatch(/non-modal popover/);
    expect(result.whenNotToUse).toBeTruthy();
    expect(result.whenNotToUse).toContain('Checkbox / Button.Root');
    expect(result.whenNotToUse).toContain('/recipes/combobox');
  });
});

describe('get_docs_page', () => {
  it('returns the page a name, slug, path or docsUrl points to, with each example as a stub', () => {
    const page = getDocsPage('useTooltip');
    expect(page).toMatchObject({
      kind: 'page',
      slug: 'utilities/use-tooltip',
      title: 'useTooltip',
      docsUrl: `${DOCS_ORIGIN}/utilities/use-tooltip`,
      propsTables: ['useTooltip'],
      source: 'todae-docs',
    });
    if (page.kind !== 'page') throw new Error('expected a page');
    expect(page.markdown).toContain('Example `TooltipTime.tsx`');
    expect(page.markdown).toContain('get_example');
    expect(page.markdown).not.toContain('<Example of={TooltipTime} />');
    expect(page.markdown).not.toMatch(/\]\(\//);
    const inlined = getDocsPage('useTooltip', { includeCode: true });
    if (inlined.kind === 'outline') throw new Error('expected the page');
    expect(inlined.markdown).toMatch(/```tsx\n[^`]*getTriggerProps[^`]*```\n\n<Example of=\{TooltipTime\} \/>/);
    for (const query of [
      'utilities/use-tooltip',
      'Utilities/Use-Tooltip',
      '/utilities/use-tooltip/',
      `${DOCS_ORIGIN}/utilities/use-tooltip`,
      `${DOCS_ORIGIN}/utilities/use-tooltip?x=1`,
      'usetooltip',
    ]) {
      expect(getDocsPage(query)).toEqual(page);
    }
    expect(() => getDocsPage(`${DOCS_ORIGIN}/utilities/use-tooltip#examples`)).toThrow('No section "examples"');
    expect(getDocsPage('Tooltip.Root').slug).toBe('tooltip');
    expect(getDocsPage('RadioGroup').slug).toBe('radio');
    expect(getDocsPage('recipes/data-table').title).toBe(getRecipe('data-table').title);
  });

  it('opens the page every listed docsUrl names', () => {
    for (const row of listComponents().components) {
      if (row.docsUrl) expect(getDocsPage(row.name).docsUrl).toBe(row.docsUrl);
    }
  });

  it('opens every docs link in a page it returns', () => {
    const link = new RegExp(`\\]\\(${DOCS_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/[^)\\s]*)\\)`, 'g');
    let opened = 0;
    for (const page of listPages()) {
      const read = getDocsPage(page.slug);
      const body = 'markdown' in read && typeof read.markdown === 'string' ? read.markdown : 'intro' in read && typeof read.intro === 'string' ? read.intro : '';
      for (const [, path] of body.matchAll(link)) {
        // Pages with no MDX, such as the playground, are not docs pages the tool reads.
        if (['/', '/playground'].includes(path!.replace(/[?#].*$/, ''))) continue;
        expect(() => getDocsPage(`${DOCS_ORIGIN}${path}`), `${path} on ${page.slug}`).not.toThrow();
        opened += 1;
      }
    }
    expect(opened).toBeGreaterThan(100);
  });

  it('finds the same page for a query that is both a slug and a name', () => {
    for (const page of listPages()) {
      expect(getDocsPage(page.slug).slug).toBe(page.slug);
      const named = listComponentMeta().find((row) => row.name.toLowerCase() === page.slug);
      if (named) expect(docsUrlFor(named.name)).toBe(`${DOCS_ORIGIN}/${page.slug}`);
    }
  });

  it('refuses unknown names and paths outside the docs pages', () => {
    for (const query of ['Nope', '../tooltip', 'tooltip/..', '/etc/passwd', 'https://example.com/not-a-docs-page', `${DOCS_ORIGIN}`, '']) {
      expect(() => getDocsPage(query)).toThrow(`No docs page for "${query}".`);
    }
    expect(getDocsPage('https://example.com/tooltip').slug).toBe('tooltip');
  });
});
