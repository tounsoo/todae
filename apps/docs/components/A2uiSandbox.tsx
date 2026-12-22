'use client';

import {
  Button,
  ErrorMessage,
  Field,
  Label,
  Stack,
  StringsProvider,
  Text,
  ThemeProvider,
  ToggleGroup,
  useAnnouncer,
  type Appearance,
  type Density,
} from '@tounsoo/todae';
import { useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  buildSurfaceTree,
  MAX_RENDER_NODES,
  parseA2uiMessages,
  setAtPath,
  type A2uiActionEvent,
  type A2uiParseResult,
  type A2uiSurfaceState,
} from '../lib/a2ui/interpreter';
import { formatA2uiSample, type A2uiSampleId } from '../lib/a2ui/presets';
import { DEFAULT_LOCALE } from '../lib/i18n/config';
import { DICTIONARIES } from '../lib/i18n/dictionaries';
import { TODAE_STRINGS } from '../lib/i18n/todaeStrings';
import { useLocale } from '../lib/i18n/useLocale';
import { SurfaceNode } from './a2ui/SurfaceNode';
import { PRESETS } from './playground/presets';

const APPEARANCES: readonly Appearance[] = ['system', 'light', 'dark'];
const DENSITIES: readonly Density[] = ['compact', 'comfortable', 'spacious'];
const DARK = '(prefers-color-scheme: dark)';

type LoggedEvent = A2uiActionEvent & { id: number };

type EditorState = {
  source: string;
  parsed: A2uiParseResult;
  lastValidSurfaces: A2uiSurfaceState[];
};

function createEditorState(sampleId: A2uiSampleId): EditorState {
  const source = formatA2uiSample(sampleId);
  const parsed = parseA2uiMessages(source);
  return {
    source,
    parsed,
    lastValidSurfaces: parsed.ok ? parsed.surfaces : [],
  };
}

function subscribeScheme(onChange: () => void) {
  const query = window.matchMedia(DARK);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function useResolvedAppearance(appearance: Appearance): 'light' | 'dark' {
  const systemDark = useSyncExternalStore(
    subscribeScheme,
    () => window.matchMedia(DARK).matches,
    () => false,
  );
  if (appearance === 'system') return systemDark ? 'dark' : 'light';
  return appearance;
}

export function A2uiSandbox() {
  const locale = useLocale();
  const copy = DICTIONARIES[locale].a2uiSandbox;
  const announce = useAnnouncer();
  const sampleIdField = useId();
  const presetIdField = useId();
  const appearanceId = useId();
  const densityId = useId();
  const editorId = useId();
  const errorId = useId();
  const eventSeqRef = useRef(0);

  const [sampleId, setSampleId] = useState<A2uiSampleId>('welcome');
  const [editorState, setEditorState] = useState<EditorState>(() => createEditorState('welcome'));
  const [presetId, setPresetId] = useState<string>(PRESETS[0]?.id ?? 'graphite');
  const [appearance, setAppearance] = useState<Appearance>('system');
  const [density, setDensity] = useState<Density>('comfortable');
  const [dataOverrides, setDataOverrides] = useState<Record<string, unknown>>({});
  const [events, setEvents] = useState<LoggedEvent[]>([]);

  const { source, parsed, lastValidSurfaces } = editorState;
  const baseSurfaces = parsed.ok ? parsed.surfaces : lastValidSurfaces;
  const surfaceTrees = useMemo(
    () => baseSurfaces.map((surface) => ({ id: surface.id, tree: buildSurfaceTree(surface, MAX_RENDER_NODES) })),
    [baseSurfaces],
  );
  const activeSurfaces = useMemo(
    () =>
      baseSurfaces.map((surface, index) => ({
        surface: Object.hasOwn(dataOverrides, surface.id) ? { ...surface, data: dataOverrides[surface.id] } : surface,
        tree: surfaceTrees[index]?.tree ?? null,
      })),
    [baseSurfaces, surfaceTrees, dataOverrides],
  );

  const resolvedAppearance = useResolvedAppearance(appearance);
  const preset = PRESETS.find((candidate) => candidate.id === presetId) ?? PRESETS[0];
  const overrides = preset ? preset[resolvedAppearance] : {};
  const error = parsed.ok ? null : parsed.error;
  const warnings = parsed.ok ? parsed.warnings : [];
  const englishLang = locale === DEFAULT_LOCALE ? undefined : DEFAULT_LOCALE;
  const [warningsPrefix = '', warningsSuffix = ''] = copy.warnings.split('{list}');

  function formatActionRecorded(event: A2uiActionEvent): string {
    return copy.actionRecorded.replace('{name}', event.name).replace('{surface}', event.surfaceId);
  }

  function loadSample(nextId: A2uiSampleId) {
    setSampleId(nextId);
    setEditorState(createEditorState(nextId));
    setDataOverrides({});
    setEvents([]);
  }

  function handleSourceChange(next: string) {
    const nextParsed = parseA2uiMessages(next);
    setEditorState((previous) => ({
      source: next,
      parsed: nextParsed,
      lastValidSurfaces: nextParsed.ok ? nextParsed.surfaces : previous.lastValidSurfaces,
    }));
    if (nextParsed.ok) setDataOverrides({});
  }

  function handleUpdateData(surfaceId: string, pointer: string, value: unknown) {
    setDataOverrides((previous) => {
      const baseSurface = baseSurfaces.find((surface) => surface.id === surfaceId);
      const currentData = Object.hasOwn(previous, surfaceId) ? previous[surfaceId] : (baseSurface?.data ?? {});
      return { ...previous, [surfaceId]: setAtPath(currentData, pointer, value) };
    });
  }

  function handleAction(event: A2uiActionEvent) {
    eventSeqRef.current += 1;
    const entry: LoggedEvent = { ...event, id: eventSeqRef.current };
    setEvents((previous) => [entry, ...previous.slice(0, 7)]);
    announce(formatActionRecorded(event));
  }

  const latestEvent = events[0];
  const latestAnnouncement = latestEvent ? formatActionRecorded(latestEvent) : '';
  const hasEvents = events.length > 0;

  return (
    <section className="a2ui-sandbox" aria-label={copy.region}>
      <div className="a2ui-toolbar">
        <Field.Group className="a2ui-control">
          <Label.Root htmlFor={sampleIdField}>{copy.sample}</Label.Root>
          <Field.Root id={sampleIdField}>
            <Field.Select value={sampleId} onValueChange={(next) => loadSample(next as A2uiSampleId)}>
              <option value="welcome">{copy.samplesWelcome}</option>
              <option value="deploy">{copy.samplesDeploy}</option>
              <option value="review">{copy.samplesReview}</option>
            </Field.Select>
          </Field.Root>
        </Field.Group>

        <Field.Group className="a2ui-control">
          <Label.Root htmlFor={presetIdField}>{copy.preset}</Label.Root>
          <Field.Root id={presetIdField}>
            <Field.Select value={presetId} onValueChange={setPresetId}>
              {PRESETS.map((candidate) => (
                <option key={candidate.id} value={candidate.id} lang="en">
                  {candidate.name}
                </option>
              ))}
            </Field.Select>
          </Field.Root>
        </Field.Group>

        <div className="a2ui-control">
          <span className="a2ui-label" id={appearanceId}>
            {copy.appearance}
          </span>
          <ToggleGroup.Root
            aria-labelledby={appearanceId}
            value={appearance}
            onValueChange={(next) => next && setAppearance(next as Appearance)}
          >
            {APPEARANCES.map((option) => (
              <ToggleGroup.Item key={option} value={option} lang="en">
                {option}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </div>

        <div className="a2ui-control">
          <span className="a2ui-label" id={densityId}>
            {copy.density}
          </span>
          <ToggleGroup.Root
            aria-labelledby={densityId}
            value={density}
            onValueChange={(next) => next && setDensity(next as Density)}
          >
            {DENSITIES.map((option) => (
              <ToggleGroup.Item key={option} value={option} lang="en">
                {option}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </div>
      </div>

      <div className="a2ui-grid">
        <div className="a2ui-editor-pane">
          <div className="a2ui-pane-head">
            <Label.Root htmlFor={editorId}>{copy.editor}</Label.Root>
            <Button.Root variant="ghost" onClick={() => loadSample(sampleId)}>
              {copy.reset}
            </Button.Root>
          </div>
          <Field.Root id={editorId} invalid={error !== null} aria-describedby={error ? errorId : undefined}>
            <Field.Textarea
              className="a2ui-json-input"
              rows={18}
              spellCheck={false}
              value={source}
              onValueChange={handleSourceChange}
            />
          </Field.Root>
          {error ? (
            <ErrorMessage.Root id={errorId} lang={englishLang}>
              {error}
            </ErrorMessage.Root>
          ) : null}
          {warnings.length > 0 ? (
            <p className="a2ui-warnings">
              {warningsPrefix}
              <span lang={englishLang}>{warnings.join(' ')}</span>
              {warningsSuffix}
            </p>
          ) : null}
        </div>

        <div className="a2ui-preview-pane">
          <ThemeProvider
            className="a2ui-stage"
            role="region"
            aria-label={copy.preview}
            appearance={appearance}
            overrides={overrides}
            data-density={density}
            data-preset={preset?.id ?? 'graphite'}
          >
            {activeSurfaces.length === 0 ? (
              <Text.Root tone="muted">{copy.emptySurface}</Text.Root>
            ) : (
              <StringsProvider strings={TODAE_STRINGS.en}>
                <div lang={englishLang}>
                  <Stack.Root>
                    {activeSurfaces.map(({ surface, tree }) => {
                      if (!tree) {
                        return (
                          <Text.Root key={surface.id} tone="muted" lang={locale}>
                            {copy.emptySurface}
                          </Text.Root>
                        );
                      }
                      return (
                        <SurfaceNode
                          key={surface.id}
                          surface={surface}
                          tree={tree}
                          locale={locale}
                          copy={copy}
                          onUpdateData={handleUpdateData}
                          onAction={handleAction}
                        />
                      );
                    })}
                  </Stack.Root>
                </div>
              </StringsProvider>
            )}
          </ThemeProvider>

          <div className="a2ui-actions-log">
            <div className="a2ui-pane-head">
              <span className="a2ui-label">{copy.actions}</span>
              <Button.Root
                variant="ghost"
                aria-disabled={!hasEvents || undefined}
                onClick={() => {
                  if (hasEvents) setEvents([]);
                }}
              >
                {copy.clearActions}
              </Button.Root>
            </div>
            {latestAnnouncement ? <p className="a2ui-live">{latestAnnouncement}</p> : null}
            {!hasEvents ? (
              <p className="a2ui-empty">{copy.actionsEmpty}</p>
            ) : (
              <ul className="a2ui-event-list">
                {events.map((event) => (
                  <li key={event.id}>
                    <code>{`${event.surfaceId} · ${event.name}(${JSON.stringify(event.context)})`}</code>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
