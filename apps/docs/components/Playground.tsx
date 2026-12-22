'use client';

import {
  Badge,
  BottomSheet,
  Button,
  Code,
  CodeBlock,
  Dialog,
  ErrorMessage,
  ColorPicker,
  COMPONENT_OVERRIDE_KEYS,
  createToaster,
  Field,
  Label,
  RAW_OVERRIDE_KEYS,
  ScrollArea,
  SEMANTIC_OVERRIDE_KEYS,
  Stack,
  StringsProvider,
  Tabs,
  ThemeProvider,
  ToggleGroup,
  cssVarName,
  parseThemeValue,
  themeOverrideType,
  themeValueCss,
  useClipboard,
  VisuallyHidden,
  type Appearance,
  type Density,
  type ThemeOverride,
  type ThemeOverrideKey,
} from '@tounsoo/todae';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Locale } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import type { ImportedTheme } from '../lib/token-package/importResolver';
import { packageNameProblem } from '../lib/token-package/packageName';
import { TODAE_STRINGS } from '../lib/i18n/todaeStrings';
import { MOTION_CHOICES, withMotion, type MotionChoice } from './playground/motion';
import { PRESETS, type ThemePreset } from './playground/presets';
import { ICON_LIBRARIES } from './iconLibraries';
import { ContrastPanel } from './playground/ContrastPanel';
import { MotionStage } from './playground/MotionStage';
import { optInMotion } from './playground/replay';
import { Preview, type PreviewToaster } from './playground/Preview';
import { previewDataMode, type PreviewDataMode } from './playground/worstCase';

const LAYERS = {
  raw: RAW_OVERRIDE_KEYS,
  semantic: SEMANTIC_OVERRIDE_KEYS,
  component: COMPONENT_OVERRIDE_KEYS,
} as const;

type Layer = keyof typeof LAYERS;
const LAYER_NAMES = Object.keys(LAYERS) as Layer[];
const APPEARANCES = ['system', 'light', 'dark'] as const;
const DENSITIES = ['compact', 'comfortable', 'spacious'] as const;
const DIRECTIONS = ['ltr', 'rtl'] as const;
const COMPARE_OFF = 'none';
type Direction = (typeof DIRECTIONS)[number];

function ModeToggle<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
}) {
  return (
    <div>
      <span className="pg-heading" id={id}>
        {label}
      </span>
      <ToggleGroup.Root aria-labelledby={id} value={value} onValueChange={(next) => next && onChange(next as T)}>
        {options.map((option) => (
          <ToggleGroup.Item key={option} value={option} lang="en">
            {option}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </div>
  );
}

const NO_EDITS = { light: {}, dark: {} };

function formatExportJson(light: ThemeOverride, dark: ThemeOverride): string {
  return `${JSON.stringify(JSON.stringify(light) === JSON.stringify(dark) ? light : { light, dark }, null, 2)}\n`;
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsText(file);
  });
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') return new Uint8Array(await file.arrayBuffer());
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsArrayBuffer(file);
  });
  return new Uint8Array(buffer);
}

const DARK = '(prefers-color-scheme: dark)';
// Below the width that fits the rail beside the stage, the token editor moves into a sheet.
// globals.css uses the same breakpoint.
const NARROW = 'screen and (width < 64rem)';

function subscribeTo(media: string) {
  return (onChange: () => void) => {
    const query = window.matchMedia(media);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  };
}
const subscribeScheme = subscribeTo(DARK);
const subscribeNarrow = subscribeTo(NARROW);

/** The appearance the stage resolves to, so the preset's matching override set applies. */
function useResolvedAppearance(appearance: Appearance): 'light' | 'dark' {
  const systemDark = useSyncExternalStore(
    subscribeScheme,
    () => window.matchMedia(DARK).matches,
    () => false,
  );
  if (appearance === 'system') return systemDark ? 'dark' : 'light';
  return appearance;
}

let swatchContext: CanvasRenderingContext2D | null | undefined;
const hexCache = new Map<string, string>();

/**
 * Any CSS color as #rrggbb, for a Field.Picker swatch and its ColorPicker. Painting one pixel
 * resolves every syntax the browser knows (oklch, relative colors) to sRGB.
 * One canvas serves every swatch, and each value is resolved once.
 */
function toHex(value: string): string {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (typeof document === 'undefined') return '#000000';
  const cached = hexCache.get(value);
  if (cached) return cached;
  if (swatchContext === undefined) {
    swatchContext = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  }
  const ctx = swatchContext;
  if (!ctx) return '#000000';
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000000';
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  hexCache.set(value, hex);
  return hex;
}

function TokenField({
  path,
  value,
  edited,
  colorLabel,
  onCommit,
}: {
  path: ThemeOverrideKey;
  value: string;
  edited: boolean;
  colorLabel: string;
  onCommit: (next: ThemeOverride[ThemeOverrideKey]) => void;
}) {
  const id = `token-${path.replaceAll('.', '-')}`;
  const color = themeOverrideType(path) === 'color';
  // What the reader is typing. It commits as soon as it parses, and shows as invalid until then.
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && parseThemeValue(path, draft) === null;
  return (
    <div className="token-row" data-edited={edited || undefined}>
      <label htmlFor={id}>
        <Code.Root>{path}</Code.Root>
      </label>
      <div className="token-row-inputs">
        {color ? (
          <Field.Root aria-label={`${path} ${colorLabel}`}>
            <Field.Picker swatch={toHex(value || '#000000')}>
              <ColorPicker.Root
                aria-label={`${path} ${colorLabel}`}
                value={toHex(value || '#000000')}
                onValueChange={(next) => {
                  const parsed = parseThemeValue(path, next);
                  if (parsed !== null) onCommit(parsed);
                }}
              >
                <ColorPicker.Area />
                <ColorPicker.Hue />
              </ColorPicker.Root>
            </Field.Picker>
          </Field.Root>
        ) : null}
        <Field.Root id={id} invalid={invalid}>
          <Field.TextInput
            spellCheck={false}
            value={draft ?? value}
            onChange={(event) => {
              const next = event.target.value;
              setDraft(next);
              const parsed = parseThemeValue(path, next);
              if (parsed !== null) onCommit(parsed);
            }}
            onBlur={() => setDraft(null)}
          />
        </Field.Root>
      </div>
    </div>
  );
}

function PresetCard({
  preset,
  appearance,
  selected,
  onSelect,
}: {
  preset: ThemePreset;
  appearance: 'light' | 'dark';
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <label className="preset" data-selected={selected || undefined}>
      <VisuallyHidden.Root>
        <input type="radio" name="preset" aria-label={preset.name} checked={selected} onChange={onSelect} />
      </VisuallyHidden.Root>
      {/* A tiny stage of its own: the preset paints its own swatch with Todae's tokens. */}
      <ThemeProvider appearance={appearance} overrides={preset[appearance]} className="preset-swatch" aria-hidden="true">
        <span className="preset-swatch-surface">
          <span className="preset-swatch-type">Aa</span>
          <span className="preset-swatch-accent" />
          <span className="preset-swatch-line" />
          <span className="preset-swatch-line preset-swatch-line-short" />
        </span>
      </ThemeProvider>
      <span className="preset-name" lang="en">
        {preset.name}
      </span>
    </label>
  );
}

/**
 * Whether the screen is too narrow for the rail beside the stage. The server
 * renders the wide layout; globals.css hides its token editor on narrow
 * screens until this takes over.
 */
function useNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, narrowSnapshot, () => false);
}

let lastNarrow = false;
/**
 * Printing flips NARROW off, which would close an open sheet for good. The
 * layout keeps what the screen had while printing, and globals.css handles print.
 */
function narrowSnapshot(): boolean {
  if (!window.matchMedia('print').matches) lastNarrow = window.matchMedia(NARROW).matches;
  return lastNarrow;
}

/**
 * Writes the fixed bar's height to --docs-pg-bar on the root, for the space
 * globals.css keeps at the end of the page and the root's scroll padding. Measured,
 * since the copy status and the safe area change it.
 */
function reserveBar(bar: HTMLElement | null) {
  if (!bar) return;
  const root = document.documentElement;
  const observer = new ResizeObserver(() => {
    root.style.setProperty('--docs-pg-bar', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  });
  // The border box, since the safe area changes the bar's padding and not its content.
  observer.observe(bar, { box: 'border-box' });
  return () => {
    observer.disconnect();
    root.style.removeProperty('--docs-pg-bar');
  };
}

// The dev-only worst-case switch. It writes ?data= without a navigation, so the URL keeps the choice
// over a reload, and tells the store here, since replaceState fires no event of its own.
const DEV = process.env.NODE_ENV !== 'production';
const DATA_EVENT = 'docs-playground-data';
const DATA_MODES: readonly PreviewDataMode[] = ['demo', 'worst', 'empty'];

function subscribeData(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(DATA_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(DATA_EVENT, onChange);
  };
}

function usePreviewData(): PreviewDataMode {
  return useSyncExternalStore(subscribeData, () => previewDataMode(window.location.search, !DEV), () => 'demo');
}

function setPreviewData(mode: PreviewDataMode) {
  const url = new URL(window.location.href);
  if (mode === 'demo') url.searchParams.delete('data');
  else url.searchParams.set('data', mode);
  // No state: Next skips its own router sync for state it marked, which could drop ?data= later.
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event(DATA_EVENT));
}

/** The theme playground. Each locale's /playground page renders it. */
export function Playground({ locale }: { locale: Locale }) {
  // Option values, layer names and preset names are Todae's own names and stay in English; the preview follows the locale.
  const t = DICTIONARIES[locale].playground;
  const motionCopy = DICTIONARIES[locale].motionLab;
  const [toaster] = useState<PreviewToaster>(() => createToaster());
  const clipboard = useClipboard({ resetAfter: false, copiedMessage: t.copied, failedMessage: t.copyFailed });
  const codeId = useId();
  const packageNameId = useId();
  const packageNameErrorId = useId();
  const importFileId = useId();
  const importPasteId = useId();
  const importErrorId = useId();
  const compareId = useId();
  const packageNameRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const importPasteRef = useRef<HTMLTextAreaElement>(null);
  const compareSelectRef = useRef<HTMLSelectElement>(null);
  const editThemeRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [appearance, setAppearance] = useState<Appearance>('system');
  const [density, setDensity] = useState<Density>('comfortable');
  // The preset's own motion, or one feel in its place, to compare motion across presets.
  const [motion, setMotion] = useState<MotionChoice>('preset');
  // Todae's own glyphs, or one of three icon libraries for the preview's icons and glyphs.
  const [iconsId, setIconsId] = useState('todae');
  const [direction, setDirection] = useState<Direction>('ltr');
  const [comparePresetId, setComparePresetId] = useState<string>(COMPARE_OFF);
  const [layer, setLayer] = useState<Layer>('semantic');
  const [filter, setFilter] = useState('');
  const [presetId, setPresetId] = useState<string | null>(PRESETS[0]?.id ?? 'graphite');
  const [importedName, setImportedName] = useState<string | null>(null);
  // Edits belong to the appearance they were made in, like a preset's own two sets.
  const [edits, setEdits] = useState<Record<'light' | 'dark', ThemeOverride>>(NO_EDITS);
  const [computed, setComputed] = useState<Partial<Record<ThemeOverrideKey, string>>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const narrow = useNarrow();
  const data = usePreviewData();
  // A new data set remounts the preview, so an Undo toast for the old one would undo nothing.
  useEffect(() => {
    toaster.dismiss('undo');
  }, [data, toaster]);
  const Rail = narrow ? 'div' : 'aside';
  const resolved = useResolvedAppearance(appearance);
  const preset = presetId === null ? undefined : (PRESETS.find((candidate) => candidate.id === presetId) ?? PRESETS[0]);
  const comparePreset =
    comparePresetId === COMPARE_OFF ? undefined : PRESETS.find((candidate) => candidate.id === comparePresetId);
  const presetFor = (mode: 'light' | 'dark') => withMotion(preset?.[mode] ?? {}, motion);
  // The motion replay's Opt-in motion switch. While it is on, the opt-in motions are in the copied JSON too.
  const [optIn, setOptIn] = useState(false);
  const withOptIn = (theme: ThemeOverride): ThemeOverride => (optIn ? { ...theme, ...optInMotion(theme) } : theme);
  // Everything the stage applies in one appearance: the preset with its motion, then the edits.
  // The JSON and the token package export the same, so a new kind of setting added here reaches both.
  const themeFor = (side: 'light' | 'dark'): ThemeOverride => ({ ...presetFor(side), ...edits[side] });
  const overrides = useMemo(
    () => ({ ...withMotion(preset?.[resolved] ?? {}, motion), ...edits[resolved] }),
    [preset, resolved, motion, edits],
  );
  const compareOverrides = useMemo(() => {
    if (!comparePreset) return {};
    const themed = withMotion(comparePreset[resolved], motion);
    return optIn ? { ...themed, ...optInMotion(themed) } : themed;
  }, [comparePreset, resolved, motion, optIn]);
  const primaryBrandName = importedName ?? preset?.name ?? t.compareCustom;
  const paths = LAYERS[layer].filter((path) => path.includes(filter.trim().toLowerCase()));
  const changed = Object.keys(edits.light).length + Object.keys(edits.dark).length;

  // Read what the stage resolves each shown token to, after every change that could move it.
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const next: Partial<Record<ThemeOverrideKey, string>> = {};
    for (const path of LAYERS[layer]) next[path] = style.getPropertyValue(cssVarName(path)).trim();
    setComputed(next);
  }, [layer, resolved, density, presetId, motion, edits]);

  function valueFor(path: ThemeOverrideKey): string {
    const typed = overrides[path];
    if (typed !== undefined) return themeValueCss(path, typed);
    return computed[path] ?? '';
  }

  // The JSON and the token package carry the opt-in motions too while the switch is on.
  const exportLight = withOptIn(themeFor('light'));
  const exportDark = withOptIn(themeFor('dark'));
  // One flat set when light and dark are the same, such as plain Todae with no edits.
  const exportJson = formatExportJson(exportLight, exportDark);

  // The package name follows the preset until the reader types one.
  const [typedPackageName, setTypedPackageName] = useState<string | null>(null);
  const defaultPackageBase = importedName ?? preset?.id ?? 'theme';
  const defaultPackageCandidate = defaultPackageBase.endsWith('-tokens') ? defaultPackageBase : `${defaultPackageBase}-tokens`;
  const packageName =
    typedPackageName ?? (packageNameProblem(defaultPackageCandidate) === null ? defaultPackageCandidate : 'theme-tokens');
  const packageNameError = packageNameProblem(packageName);
  const packageNameInvalid = packageNameError !== null;

  // Which theme and package name the last download was for, so its status clears once either changes, like the copy status.
  const [downloaded, setDownloaded] = useState<{ json: string; packageName: string; status: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<{ source: 'file' | 'paste'; message: string } | null>(null);
  const [imported, setImported] = useState<{ json: string; status: string } | null>(null);

  function failImport(source: 'file' | 'paste', message: string) {
    setImportError({ source, message });
    if (source === 'file') importFileRef.current?.focus();
    else importPasteRef.current?.focus();
  }

  function applyImportedTheme(result: ImportedTheme, source: 'file' | 'paste') {
    if (result.missingFiles.length > 0) {
      failImport(source, t.importMissingFiles.replace('{files}', result.missingFiles.join(', ')));
      return;
    }
    if (result.appliedCount === 0) {
      failImport(source, t.importEmpty);
      return;
    }
    setPresetId(null);
    setImportedName(result.name ?? null);
    setMotion('preset');
    setOptIn(false);
    setEdits({ light: result.light, dark: result.dark });
    const status =
      result.skippedTokens.length > 0
        ? (result.appliedCount === 1 ? t.importedOneWithSkipped : t.importedWithSkipped)
            .replace('{count}', String(result.appliedCount))
            .replace('{skipped}', String(result.skippedTokens.length))
        : (result.appliedCount === 1 ? t.importedOne : t.imported).replace('{count}', String(result.appliedCount));
    setDownloaded(null);
    clipboard.reset();
    setImported({ json: formatExportJson(result.light, result.dark), status });
    setImportError(null);
    setImportText('');
    setImportOpen(false);
  }

  async function handleImportFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setImportError(null);
    try {
      const { importPlaygroundArchive, importPlaygroundFiles } = await import('./playground/tokenPackage');
      const files = Array.from(fileList);
      const archive = files.find((file) => file.name.toLowerCase().endsWith('.zip'));
      const result = archive
        ? await importPlaygroundArchive(await readFileBytes(archive))
        : importPlaygroundFiles(
            Object.fromEntries(
              await Promise.all(
                files.map(async (file) => [file.webkitRelativePath || file.name, await readFileText(file)] as const),
              ),
            ),
          );
      applyImportedTheme(result, 'file');
    } catch {
      failImport('file', t.importFailed);
    } finally {
      if (importFileRef.current) importFileRef.current.value = '';
    }
  }

  async function handleImportPaste() {
    const trimmed = importText.trim();
    if (!trimmed) {
      failImport('paste', t.importEmpty);
      return;
    }
    setImportError(null);
    try {
      const { importPlaygroundJson } = await import('./playground/tokenPackage');
      applyImportedTheme(importPlaygroundJson(trimmed), 'paste');
    } catch {
      failImport('paste', t.importFailed);
    }
  }

  function exportOverrides() {
    // Whichever export ran last owns the status line.
    setDownloaded(null);
    setImported(null);
    void clipboard.copy(exportJson);
  }

  async function downloadPackage() {
    if (packageNameInvalid) {
      packageNameRef.current?.focus();
      return;
    }
    clipboard.reset();
    setImported(null);
    try {
      // Loaded on demand: the package reads Todae's whole token catalog.
      const { playgroundPackage } = await import('./playground/tokenPackage');
      const name = importedName ?? preset?.id ?? 'theme';
      const result = playgroundPackage({
        name,
        presetName: importedName ?? preset?.name ?? name,
        packageName,
        light: exportLight,
        dark: exportDark,
      });
      const url = URL.createObjectURL(new Blob([result.zip as BlobPart], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName;
      link.click();
      // Some browsers drop a download whose URL is revoked at once.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloaded({ json: exportJson, packageName, status: t.downloaded.replace('{file}', result.fileName) });
    } catch {
      setDownloaded({ json: exportJson, packageName, status: t.downloadFailed });
    }
  }

  // The result shows only for the JSON it was for, so it clears once the theme changes.
  const copyResult = { idle: null, copied: t.copied, failed: t.copyFailed }[clipboard.status];
  const downloadStatus = downloaded?.json === exportJson && downloaded.packageName === packageName ? downloaded.status : null;
  const importStatus = imported?.json === exportJson ? imported.status : null;
  const exportStatus = clipboard.text === exportJson ? copyResult : (downloadStatus ?? importStatus);
  const exportStatusLine = exportStatus ? <p className="pg-hint">{exportStatus}</p> : null;
  // A sheet left open when the window widens does not come back on its own.
  if (!narrow && sheetOpen) setSheetOpen(false);

  const changedLabel =
    changed > 0 ? <span className="pg-changed">{t.changed.replace('{count}', String(changed))}</span> : null;

  // One editor, in the rail on wide screens and in the sheet on narrow ones, so no id repeats.
  const tokenEditor = (
    <Tabs.Root value={layer} onValueChange={(next) => setLayer(next as Layer)}>
      <Tabs.List aria-label={t.tokenLayer}>
        {LAYER_NAMES.map((name) => (
          <Tabs.Tab key={name} value={name} lang="en">
            {name}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {LAYER_NAMES.map((name) => (
        <Tabs.Panel key={name} value={name} className="pg-token-panel">
          {name === layer ? (
            <>
              <Field.Root aria-label={t.filter} className="pg-filter">
                <Field.TextInput
                  type="search"
                  placeholder={t.filter}
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </Field.Root>
              <div className="pg-token-list">
                {paths.length === 0 ? <p className="pg-empty">{t.noMatch}</p> : null}
                {paths.map((path) => (
                  <TokenField
                    key={`${presetId ?? 'imported'}:${resolved}:${motion}:${path}`}
                    path={path}
                    value={valueFor(path)}
                    edited={edits[resolved][path] !== undefined}
                    colorLabel={t.color}
                    onCommit={(next) =>
                      setEdits((prev) => ({ ...prev, [resolved]: { ...prev[resolved], [path]: next } }))
                    }
                  />
                ))}
              </div>
            </>
          ) : null}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );

  // Rendered once, in the rail or the sheet, so its ids never repeat.
  const packageNameField = (
    <Field.Group>
      <Label.Root htmlFor={packageNameId}>{t.packageName}</Label.Root>
      <Field.Root id={packageNameId} invalid={packageNameInvalid} aria-describedby={packageNameInvalid ? packageNameErrorId : undefined}>
        <Field.TextInput
          ref={packageNameRef}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          value={packageName}
          onChange={(event) => setTypedPackageName(event.target.value)}
        />
      </Field.Root>
      {packageNameError ? (
        <ErrorMessage.Root id={packageNameErrorId}>{DICTIONARIES[locale].packageNameProblems[packageNameError]}</ErrorMessage.Root>
      ) : null}
    </Field.Group>
  );

  const actions = (
    <div className="pg-actions">
      <Button.Root
        variant="secondary"
        onClick={() => {
          setEdits(NO_EDITS);
          if (presetId === null) {
            setPresetId(PRESETS[0]?.id ?? 'graphite');
            setImportedName(null);
          }
        }}
      >
        {t.reset}
      </Button.Root>
      <Button.Root onClick={exportOverrides}>{t.export}</Button.Root>
      <Button.Root variant="secondary" className="pg-download" onClick={() => void downloadPackage()}>
        {t.downloadPackage}
      </Button.Root>
    </div>
  );

  // The same string the Copy JSON button writes, shown so the reader can check it first.
  const codePanel = (
    <section className="pg-section">
      <div className="pg-code-head">
        <h2 className="pg-heading" id={codeId}>
          {t.code}
        </h2>
        <div className="pg-code-actions">
          <Button.Root
            variant="secondary"
            aria-haspopup="dialog"
            onClick={() => {
              setImportError(null);
              setImportOpen(true);
            }}
          >
            {t.importTheme}
          </Button.Root>
          <Button.Root variant="secondary" onClick={exportOverrides}>
            {t.copyCode}
          </Button.Root>
        </div>
      </div>
      <CodeBlock.Root className="pg-code" role="region" aria-labelledby={codeId} tabIndex={0}>
        <code>{exportJson}</code>
      </CodeBlock.Root>
    </section>
  );

  // The presets and modes, in the rail on wide screens and in the sheet on narrow ones.
  const themeControls = (
    <>
      <fieldset className="pg-section">
        <legend className="pg-heading">{t.presets}</legend>
        {/* Sideways in the sheet's one row; a grid that fits in the rail. */}
        <ScrollArea.Root className="preset-scroll" axis={narrow ? 'inline' : 'block'} focusable={false}>
          <div className="preset-grid">
            {PRESETS.map((candidate) => (
              <PresetCard
                key={candidate.id}
                preset={candidate}
                appearance={resolved}
                selected={candidate.id === presetId}
                // A new preset starts clean, so its tokens show instead of earlier edits.
                onSelect={() => {
                  setPresetId(candidate.id);
                  setImportedName(null);
                  setEdits(NO_EDITS);
                }}
              />
            ))}
          </div>
        </ScrollArea.Root>
      </fieldset>

      <div className="pg-section pg-modes">
        <ModeToggle id="pg-appearance" label={t.appearance} value={appearance} options={APPEARANCES} onChange={setAppearance} />
        <ModeToggle id="pg-density" label={t.density} value={density} options={DENSITIES} onChange={setDensity} />
        <ModeToggle id="pg-motion" label={t.motion} value={motion} options={MOTION_CHOICES} onChange={setMotion} />
        <div>
          <span className="pg-heading" id="pg-icons">
            {t.icons}
          </span>
          <ToggleGroup.Root aria-labelledby="pg-icons" value={iconsId} onValueChange={(next) => next && setIconsId(next)}>
            <ToggleGroup.Item value="todae" lang="en">
              Todae
            </ToggleGroup.Item>
            {ICON_LIBRARIES.map((library) => (
              <ToggleGroup.Item key={library.id} value={library.id} lang="en">
                {library.name}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </div>
        <ModeToggle id="pg-direction" label={t.direction} value={direction} options={DIRECTIONS} onChange={setDirection} />
        <Field.Group>
          <Label.Root htmlFor={compareId} className="pg-heading">
            {t.compare}
          </Label.Root>
          <Field.Root id={compareId}>
            <Field.Select
              ref={compareSelectRef}
              value={comparePresetId}
              onValueChange={setComparePresetId}
            >
              <option value={COMPARE_OFF}>{t.compareOff}</option>
              {PRESETS.map((candidate) => (
                <option key={candidate.id} value={candidate.id} lang="en">
                  {candidate.name}
                </option>
              ))}
            </Field.Select>
          </Field.Root>
        </Field.Group>
      </div>
    </>
  );

  const tokenSection = (
    <section className="pg-section pg-tokens" aria-labelledby="pg-tokens">
      <Stack.Root direction="row" justify="between" align="baseline">
        <h2 className="pg-heading" id="pg-tokens">
          {t.tokens}
        </h2>
        {changedLabel}
      </Stack.Root>
      {tokenEditor}
    </section>
  );

  const contrastSection = (
    <ContrastPanel
      appearance={resolved}
      overrides={overrides}
      copy={t}
      onApplyFix={(path, value) =>
        setEdits((prev) => ({ ...prev, [resolved]: { ...prev[resolved], [path]: value } }))
      }
    />
  );

  const activeLibrary = ICON_LIBRARIES.find((library) => library.id === iconsId);

  return (
    <div className="playground">
      {/* On narrow screens the controls are in the sheet, so the rail is only the intro, not a landmark. */}
      <Rail className="pg-rail" aria-label={narrow ? undefined : t.rail}>
        <ScrollArea.Root className="pg-rail-scroll" focusable={false}>
          <div className="pg-rail-body">
            <div className="pg-intro">
              <h1>{t.title}</h1>
              <p>{t.lead}</p>
            </div>

            {narrow ? null : (
              <>
                {themeControls}
                {contrastSection}
                {tokenSection}
                {codePanel}
                {packageNameField}
                {actions}
                <p className="pg-hint">{exportStatus ?? t.exportHint}</p>
              </>
            )}
          </div>
        </ScrollArea.Root>
      </Rail>
      {/* Overrides only beat density tokens on the element that carries
          data-density, so the stage carries both. */}
      <div className="pg-stage-theme">
        <div className="pg-stage-grid" data-comparing={comparePreset ? '' : undefined}>
          <div className="pg-stage-pane" data-compare-role="primary">
            {comparePreset ? (
              <div className="pg-compare-bar">
                <span className="pg-compare-title">
                  <span lang={preset ? 'en' : undefined}>{primaryBrandName}</span>
                  {changedLabel}
                </span>
              </div>
            ) : null}
            <ThemeProvider
              ref={stageRef}
              className="pg-stage"
              role="region"
              aria-label={t.stage}
              appearance={appearance}
              overrides={overrides}
              dir={direction}
              data-density={density}
              data-preset={presetId ?? 'imported'}
            >
              {/* The preview is a product in the reader's language, so Todae's own text is too. */}
              <StringsProvider strings={TODAE_STRINGS[locale]}>
                {/* The replay lays slow motion and the opt-in motions over the preview too, but not over the stage's own tokens, so the editor never shows them. The JSON carries the opt-in motions while that switch is on. */}
                <MotionStage
                  overrides={overrides}
                  optIn={optIn}
                  onOptInChange={setOptIn}
                  toaster={toaster}
                  copy={motionCopy}
                  placement={comparePreset ? 'after' : 'before'}
                >
                  <Preview
                    key={data}
                    data={data}
                    locale={locale}
                    library={activeLibrary}
                    toaster={toaster}
                  />
                </MotionStage>
              </StringsProvider>
            </ThemeProvider>
          </div>
          {comparePreset ? (
            <div className="pg-stage-pane" data-compare-role="compare">
              <div className="pg-compare-bar">
                <span className="pg-compare-title" lang="en">
                  {comparePreset.name}
                </span>
                <Button.Root
                  variant="ghost"
                  onClick={() => {
                    setComparePresetId(COMPARE_OFF);
                    const target = compareSelectRef.current ?? editThemeRef.current;
                    target?.focus({ preventScroll: true });
                  }}
                >
                  {t.compareStop}
                </Button.Root>
              </div>
              <ThemeProvider
                className="pg-stage pg-stage-compare"
                role="region"
                aria-label={t.compareStage.replace('{name}', comparePreset.name)}
                appearance={appearance}
                overrides={compareOverrides}
                dir={direction}
                data-density={density}
                data-preset={comparePreset.id}
              >
                <StringsProvider strings={TODAE_STRINGS[locale]}>
                  <Preview
                    key={`compare:${data}`}
                    data={data}
                    locale={locale}
                    library={activeLibrary}
                    toaster={toaster}
                    toastRegion={false}
                    landmarkPrefix={comparePreset.name}
                    shortcuts={false}
                  />
                </StringsProvider>
              </ThemeProvider>
            </div>
          ) : null}
        </div>
      </div>
      {DEV ? (
        // Plain chrome, not part of the theme under test, and never in a production build.
        <div className="pg-dev-data" lang="en">
          <ToggleGroup.Root
            aria-label="Preview data (dev only)"
            value={data}
            onValueChange={(next) => next && setPreviewData(next as PreviewDataMode)}
          >
            {DATA_MODES.map((mode) => (
              <ToggleGroup.Item key={mode} value={mode}>
                {{ demo: 'Demo data', worst: 'Worst case', empty: 'Empty' }[mode]}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </div>
      ) : null}
      {narrow ? (
        <>
          {/* Narrow screens: the stage sits right under the theme controls, and the
            tokens open in a sheet over its lower half. */}
          <div className="pg-sheet-bar" ref={reserveBar}>
            <Button.Root
              ref={editThemeRef}
              variant="secondary"
              aria-haspopup="dialog"
              onClick={() => {
                // The sheet covers the lower half, so a stage whose top is still below the viewport's
                // top is scrolled to sit under the top bar. One already scrolled past that stays put.
                const stage = stageRef.current;
                if (stage && stage.getBoundingClientRect().top > 0) stage.scrollIntoView({ block: 'start' });
                setSheetOpen(true);
              }}
            >
              {t.editTheme}
              {changed > 0 ? (
                <>
                  <Badge.Root aria-hidden="true">{changed}</Badge.Root>
                  <VisuallyHidden.Root>{`(${t.changed.replace('{count}', String(changed))})`}</VisuallyHidden.Root>
                </>
              ) : null}
            </Button.Root>
            <Button.Root onClick={exportOverrides}>{t.export}</Button.Root>
            {exportStatusLine}
          </div>
          <BottomSheet.Root className="pg-sheet" open={sheetOpen} onOpenChange={setSheetOpen}>
            {/* The site sets no StringsProvider, so the sheet's own controls get this locale's names here. */}
            <BottomSheet.Grabber aria-label={t.resizeSheet} />
            <BottomSheet.Header className="pg-sheet-head">
              <BottomSheet.Title>{t.rail}</BottomSheet.Title>
              <BottomSheet.Close aria-label={t.closeSheet} />
            </BottomSheet.Header>
            <BottomSheet.Body className="pg-sheet-body">
              {themeControls}
              {contrastSection}
              {tokenSection}
              {codePanel}
              {packageNameField}
              {/* At the end of the list, so it leaves the short sheet's room to the tokens. */}
              <BottomSheet.Description className="pg-hint">{t.exportHint}</BottomSheet.Description>
            </BottomSheet.Body>
            <BottomSheet.Footer className="pg-sheet-foot">
              {actions}
              {exportStatusLine}
            </BottomSheet.Footer>
          </BottomSheet.Root>
        </>
      ) : null}
      <Dialog.Root
        open={importOpen}
        initialFocusRef={importFileRef}
        onOpenChange={(next) => {
          setImportOpen(next);
          if (!next) setImportError(null);
        }}
      >
        <Dialog.Header>
          <Dialog.Title>{t.importTitle}</Dialog.Title>
          <Dialog.Close aria-label={DICTIONARIES[locale].closeMenu} />
        </Dialog.Header>
        <Dialog.Description>{t.importLead}</Dialog.Description>
        <Dialog.Body className="pg-import-body">
          <div className="pg-file-field">
            <Label.Root htmlFor={importFileId}>{t.importFiles}</Label.Root>
            <input
              ref={importFileRef}
              id={importFileId}
              className="pg-file-input"
              type="file"
              accept=".json,.zip,application/json,application/zip"
              multiple
              aria-invalid={importError?.source === 'file' || undefined}
              aria-describedby={importError?.source === 'file' ? importErrorId : undefined}
              onChange={(event) => void handleImportFiles(event.target.files)}
            />
          </div>
          <Field.Group>
            <Label.Root htmlFor={importPasteId}>{t.importPaste}</Label.Root>
            <Field.Root
              id={importPasteId}
              invalid={importError?.source === 'paste'}
              aria-describedby={importError?.source === 'paste' ? importErrorId : undefined}
            >
              <Field.Textarea
                ref={importPasteRef}
                rows={6}
                spellCheck={false}
                placeholder={t.importPlaceholder}
                value={importText}
                onChange={(event) => {
                  setImportText(event.target.value);
                  if (importError?.source === 'paste') setImportError(null);
                }}
              />
            </Field.Root>
          </Field.Group>
          {importError ? (
            <ErrorMessage.Root id={importErrorId} role="alert">
              {importError.message}
            </ErrorMessage.Root>
          ) : null}
        </Dialog.Body>
        <Dialog.Footer>
          <Dialog.Close variant="secondary">{t.importCancel}</Dialog.Close>
          <Button.Root onClick={() => void handleImportPaste()}>{t.importApply}</Button.Root>
        </Dialog.Footer>
      </Dialog.Root>
    </div>
  );
}
