'use client';

import {
  Button,
  Card,
  Checkbox,
  Dialog,
  ErrorMessage,
  Field,
  Label,
  OptionList,
  Popover,
  RadioGroup,
  Separator,
  Slider,
  Stack,
  StringsProvider,
  Tabs,
  Text,
  ThemeProvider,
  ToggleGroup,
  useCombobox,
  type Appearance,
  type Density,
} from '@tounsoo/todae';
import { Calendar, Check, CircleUser, Plus, Search, X, type LucideIcon } from 'lucide-react';
import { useId, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import {
  extractBindingPath,
  parseA2uiMessages,
  resolveActionEvent,
  resolveDynamicValue,
  setAtPath,
  type A2uiActionEvent,
  type A2uiChildRef,
  type A2uiComponent,
  type A2uiSurfaceState,
} from '../lib/a2ui/interpreter';
import { formatA2uiSample, type A2uiSampleId } from '../lib/a2ui/presets';
import { DEFAULT_LOCALE } from '../lib/i18n/config';
import { DICTIONARIES, type Dictionary } from '../lib/i18n/dictionaries';
import { TODAE_STRINGS } from '../lib/i18n/todaeStrings';
import { useLocale } from '../lib/i18n/useLocale';
import { PRESETS } from './playground/presets';

const APPEARANCES: readonly Appearance[] = ['system', 'light', 'dark'];
const DENSITIES: readonly Density[] = ['compact', 'comfortable', 'spacious'];
const DARK = '(prefers-color-scheme: dark)';
const JUSTIFY = { start: 'start', center: 'center', end: 'end', spaceBetween: 'between' } as const;
const ALIGN = new Set(['start', 'center', 'end', 'stretch', 'baseline']);
const ICONS: Record<string, LucideIcon> = {
  accountCircle: CircleUser,
  add: Plus,
  calendarToday: Calendar,
  check: Check,
  close: X,
  search: Search,
};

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

function grow(weight: unknown): CSSProperties | undefined {
  return typeof weight === 'number' && Number.isFinite(weight) ? { flexGrow: weight } : undefined;
}

function justifyOf(value: unknown): (typeof JUSTIFY)[keyof typeof JUSTIFY] | undefined {
  return typeof value === 'string' && value in JUSTIFY ? JUSTIFY[value as keyof typeof JUSTIFY] : undefined;
}

function alignOf(value: unknown): 'start' | 'center' | 'end' | 'stretch' | 'baseline' | undefined {
  return typeof value === 'string' && ALIGN.has(value)
    ? (value as 'start' | 'center' | 'end' | 'stretch' | 'baseline')
    : undefined;
}

function safeUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function safePlainDate(value: string): Temporal.PlainDate | null {
  try {
    return value ? Temporal.PlainDate.from(value) : null;
  } catch {
    return null;
  }
}

function safePlainTime(value: string): Temporal.PlainTime | null {
  try {
    return value ? Temporal.PlainTime.from(value) : null;
  } catch {
    return null;
  }
}

function safePlainDateTime(value: string): Temporal.PlainDateTime | null {
  try {
    return value ? Temporal.PlainDateTime.from(value) : null;
  } catch {
    return null;
  }
}

function normalizeOptions(raw: unknown): { label: string; value: string }[] {
  if (!Array.isArray(raw)) return [];
  const result: { label: string; value: string }[] = [];
  for (const item of raw) {
    if (typeof item === 'object' && item !== null && 'value' in item && typeof item.value === 'string') {
      const label = 'label' in item && typeof item.label === 'string' ? item.label : item.value;
      result.push({ label, value: item.value });
    }
  }
  return result;
}

function FilteredSingleChoices({
  label,
  options,
  value,
  setValue,
}: {
  label: string;
  options: { label: string; value: string }[];
  value: string[];
  setValue: (next: string[]) => void;
}) {
  const cb = useCombobox({
    options,
    presentation: 'popover',
    selectionMode: 'single',
    value: value[0] ?? null,
    onValueChange: (next) => setValue(next ? [next] : []),
  });
  return (
    <>
      <Field.Group>
        <Label.Root {...cb.getLabelProps()}>{label}</Label.Root>
        <Field.Root {...cb.getAnchorProps()}>
          <Field.TextInput {...cb.getInputProps()} />
        </Field.Root>
      </Field.Group>
      <Popover.Root {...cb.getPopoverProps()}>
        <OptionList.Root {...cb.getListboxProps()}>
          {cb.items.map((item) => (
            <OptionList.Option key={item.id} {...cb.getOptionProps(item)} />
          ))}
        </OptionList.Root>
      </Popover.Root>
    </>
  );
}

function FilteredMultipleChoices({
  label,
  options,
  value,
  setValue,
}: {
  label: string;
  options: { label: string; value: string }[];
  value: string[];
  setValue: (next: string[]) => void;
}) {
  const cb = useCombobox({
    options,
    presentation: 'popover',
    selectionMode: 'multiple',
    value,
    onValueChange: (next) => setValue([...next]),
  });
  return (
    <>
      <Field.Group>
        <Label.Root {...cb.getLabelProps()}>{label}</Label.Root>
        <Field.Root {...cb.getAnchorProps()}>
          <Field.ChipInput {...cb.getChipInputProps()} />
        </Field.Root>
      </Field.Group>
      <Popover.Root {...cb.getPopoverProps()}>
        <OptionList.Root {...cb.getListboxProps()}>
          {cb.items.map((item) => (
            <OptionList.Option key={item.id} {...cb.getOptionProps(item)} />
          ))}
        </OptionList.Root>
      </Popover.Root>
    </>
  );
}

function FilteredChoices({
  label,
  variant,
  options,
  value,
  setValue,
}: {
  label: string;
  variant?: string;
  options: { label: string; value: string }[];
  value: string[];
  setValue: (next: string[]) => void;
}) {
  if (variant === 'multipleSelection') {
    return <FilteredMultipleChoices label={label} options={options} value={value} setValue={setValue} />;
  }
  return <FilteredSingleChoices label={label} options={options} value={value} setValue={setValue} />;
}

function ModalNode({
  title,
  trigger,
  content,
}: {
  title: string;
  trigger: ReactNode;
  content: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="a2ui-modal-trigger" onClick={() => setOpen(true)}>
        {trigger}
      </div>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Header>
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close />
        </Dialog.Header>
        <Dialog.Body>{content}</Dialog.Body>
      </Dialog.Root>
    </>
  );
}

function SurfaceNode({
  surface,
  node,
  basePath,
  ancestors,
  copy,
  onUpdateData,
  onAction,
}: {
  surface: A2uiSurfaceState;
  node: A2uiComponent;
  basePath?: string;
  ancestors: ReadonlySet<string>;
  copy: Dictionary['a2uiSandbox'];
  onUpdateData: (surfaceId: string, pointer: string, value: unknown) => void;
  onAction: (event: A2uiActionEvent) => void;
}) {
  const idBase = useId();
  const resolve = (value: unknown) => resolveDynamicValue(value, surface.data, basePath);
  const resolveString = (value: unknown, fallback = ''): string => {
    const resolved = resolve(value);
    if (typeof resolved === 'string') return resolved;
    if (typeof resolved === 'number' || typeof resolved === 'boolean') return String(resolved);
    return fallback;
  };
  const writeBound = (rawProp: unknown, next: unknown) => {
    const pointer = extractBindingPath(rawProp, basePath);
    if (pointer !== null) onUpdateData(surface.id, pointer, next);
  };
  const nextAncestors = new Set(ancestors);
  nextAncestors.add(node.id);

  const renderRef = (ref: unknown, key: string): ReactNode => {
    let targetId: string | null = null;
    let nextBase = basePath;
    if (typeof ref === 'string') {
      targetId = ref;
    } else if (typeof ref === 'object' && ref !== null && 'id' in ref && typeof (ref as A2uiChildRef & { id: unknown }).id === 'string') {
      const typed = ref as { id: string; basePath?: string };
      targetId = typed.id;
      if (typeof typed.basePath === 'string') nextBase = typed.basePath;
    }
    if (!targetId) return null;
    if (nextAncestors.has(targetId)) {
      return (
        <Text.Root key={key} tone="muted">
          {copy.cycleDetected.replace('{id}', targetId)}
        </Text.Root>
      );
    }
    const child = Object.hasOwn(surface.components, targetId) ? surface.components[targetId] : undefined;
    if (!child) return null;
    return (
      <SurfaceNode
        key={key}
        surface={surface}
        node={child}
        basePath={nextBase}
        ancestors={nextAncestors}
        copy={copy}
        onUpdateData={onUpdateData}
        onAction={onAction}
      />
    );
  };

  const style = grow(node.weight);

  switch (node.component) {
    case 'Text':
      return (
        <Text.Root tone={node.variant === 'caption' ? 'muted' : 'default'} style={style}>
          {resolveString(node.text)}
        </Text.Root>
      );

    case 'Icon': {
      const name = resolve(node.name);
      if (typeof name === 'object' && name !== null && 'svgPath' in name && typeof name.svgPath === 'string') {
        return (
          <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" style={style}>
            <path d={name.svgPath} fill="currentColor" />
          </svg>
        );
      }
      const Glyph = typeof name === 'string' && Object.hasOwn(ICONS, name) ? ICONS[name] : undefined;
      return Glyph ? <Glyph aria-hidden="true" size={16} style={style} /> : null;
    }

    case 'Image': {
      const src = safeUrl(resolve(node.url));
      if (!src) return null;
      const fit = node.fit === 'scaleDown' ? 'scale-down' : typeof node.fit === 'string' ? node.fit : undefined;
      return (
        <img
          src={src}
          alt={resolveString(node.description)}
          className="a2ui-media"
          style={{ ...style, objectFit: fit as CSSProperties['objectFit'] }}
        />
      );
    }

    case 'Video': {
      const src = safeUrl(resolve(node.url));
      if (!src) return null;
      return <video controls src={src} poster={safeUrl(resolve(node.posterUrl))} className="a2ui-media" style={style} />;
    }

    case 'AudioPlayer': {
      const src = safeUrl(resolve(node.url));
      if (!src) return null;
      const description = resolveString(node.description);
      return (
        <Stack.Root direction="row" align="center" style={style}>
          {description ? <Text.Root>{description}</Text.Root> : null}
          <audio controls src={src} />
        </Stack.Root>
      );
    }

    case 'Row':
      return (
        <Stack.Root
          direction="row"
          wrap
          align={alignOf(node.align)}
          justify={justifyOf(node.justify)}
          style={style}
        >
          {(Array.isArray(node.children) ? node.children : []).map((child, index) => renderRef(child, `${node.id}:${index}`))}
        </Stack.Root>
      );

    case 'Column':
      return (
        <Stack.Root
          direction="column"
          align={alignOf(node.align)}
          justify={justifyOf(node.justify)}
          style={style}
        >
          {(Array.isArray(node.children) ? node.children : []).map((child, index) => renderRef(child, `${node.id}:${index}`))}
        </Stack.Root>
      );

    case 'List':
      return (
        <Stack.Root
          as="ul"
          className="a2ui-list"
          direction={node.direction === 'horizontal' ? 'row' : 'column'}
          align={alignOf(node.align)}
          style={style}
        >
          {(Array.isArray(node.children) ? node.children : []).map((child, index) => (
            <li key={`${node.id}:${index}`}>{renderRef(child, `${node.id}:li:${index}`)}</li>
          ))}
        </Stack.Root>
      );

    case 'Card':
      return (
        <Card.Root style={style}>
          <Card.Body>{renderRef(node.child, `${node.id}:child`)}</Card.Body>
        </Card.Root>
      );

    case 'Tabs': {
      const tabs = Array.isArray(node.tabs)
        ? node.tabs.filter(
            (entry): entry is { title?: unknown; child?: unknown } => typeof entry === 'object' && entry !== null,
          )
        : [];
      if (tabs.length === 0) return null;
      return (
        <Tabs.Root defaultValue="0" style={style}>
          <Tabs.List aria-label={resolveString(node.label, 'Tabs')}>
            {tabs.map((tab, index) => (
              <Tabs.Tab key={`${node.id}:tab:${index}`} value={String(index)}>
                {resolveString(tab.title, `Tab ${index + 1}`)}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {tabs.map((tab, index) => (
            <Tabs.Panel key={`${node.id}:panel:${index}`} value={String(index)} className="a2ui-tab-panel">
              {renderRef(tab.child, `${node.id}:tab-child:${index}`)}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
      );
    }

    case 'Modal':
      return (
        <ModalNode
          title={resolveString(node.title, 'Dialog')}
          trigger={renderRef(node.trigger, `${node.id}:trigger`)}
          content={renderRef(node.content, `${node.id}:content`)}
        />
      );

    case 'Divider':
      return <Separator.Root orientation={node.axis === 'vertical' ? 'vertical' : 'horizontal'} style={style} />;

    case 'Button': {
      const variant = node.variant === 'primary' ? 'primary' : node.variant === 'borderless' ? 'ghost' : 'secondary';
      return (
        <Button.Root
          variant={variant}
          style={style}
          onClick={() => {
            const event = resolveActionEvent(node.action, surface.id, surface.data, basePath);
            if (event) onAction(event);
          }}
        >
          {renderRef(node.child, `${node.id}:child`)}
        </Button.Root>
      );
    }

    case 'TextField': {
      const label = resolveString(node.label, node.id);
      const placeholder = resolveString(node.placeholder);
      const current = resolveString(node.value);
      const invalid = node.isValid === false;
      if (node.variant === 'number') {
        const parsed = current !== '' ? Number(current) : null;
        return (
          <Field.Group style={style}>
            <Label.Root htmlFor={idBase}>{label}</Label.Root>
            <Field.Root id={idBase} invalid={invalid}>
              <Field.NumberInput
                value={parsed !== null && Number.isNaN(parsed) ? null : parsed}
                onValueChange={(next) => writeBound(node.value, next === null ? '' : String(next))}
              />
            </Field.Root>
          </Field.Group>
        );
      }
      if (node.variant === 'longText') {
        return (
          <Field.Group style={style}>
            <Label.Root htmlFor={idBase}>{label}</Label.Root>
            <Field.Root id={idBase} invalid={invalid}>
              <Field.Textarea
                placeholder={placeholder || undefined}
                value={current}
                onValueChange={(next) => writeBound(node.value, next)}
              />
            </Field.Root>
          </Field.Group>
        );
      }
      return (
        <Field.Group style={style}>
          <Label.Root htmlFor={idBase}>{label}</Label.Root>
          <Field.Root id={idBase} invalid={invalid}>
            <Field.TextInput
              type={node.variant === 'obscured' ? 'password' : 'text'}
              placeholder={placeholder || undefined}
              value={current}
              onValueChange={(next) => writeBound(node.value, next)}
            />
          </Field.Root>
        </Field.Group>
      );
    }

    case 'CheckBox': {
      const checked = Boolean(resolve(node.value));
      return (
        <Checkbox.Root
          checked={checked}
          invalid={node.isValid === false}
          onCheckedChange={(next) => writeBound(node.value, Boolean(next))}
          style={style}
        >
          {resolveString(node.label, node.id)}
        </Checkbox.Root>
      );
    }

    case 'ChoicePicker': {
      const label = resolveString(node.label, 'Choices');
      const options = normalizeOptions(resolve(node.options));
      const rawSelected = resolve(node.value);
      const selected = Array.isArray(rawSelected)
        ? rawSelected.filter((item): item is string => typeof item === 'string')
        : [];
      const setSelected = (next: string[]) => writeBound(node.value, next);
      const variant = typeof node.variant === 'string' ? node.variant : undefined;

      if (node.filterable === true) {
        return (
          <div style={style}>
            <FilteredChoices label={label} variant={variant} options={options} value={selected} setValue={setSelected} />
          </div>
        );
      }
      if (node.displayStyle === 'chips') {
        const multiple = variant === 'multipleSelection';
        return (
          <Field.Group style={style}>
            <Text.Root as="span" id={idBase} weight="medium">
              {label}
            </Text.Root>
            {multiple ? (
              <ToggleGroup.Root
                aria-labelledby={idBase}
                selectionMode="multiple"
                value={selected}
                onValueChange={(next) => setSelected([...next])}
              >
                {options.map((option) => (
                  <ToggleGroup.Item key={option.value} value={option.value}>
                    {option.label}
                  </ToggleGroup.Item>
                ))}
              </ToggleGroup.Root>
            ) : (
              <ToggleGroup.Root
                aria-labelledby={idBase}
                selectionMode="single"
                value={selected[0] ?? null}
                onValueChange={(next) => setSelected(next ? [next] : [])}
              >
                {options.map((option) => (
                  <ToggleGroup.Item key={option.value} value={option.value}>
                    {option.label}
                  </ToggleGroup.Item>
                ))}
              </ToggleGroup.Root>
            )}
          </Field.Group>
        );
      }
      if (variant === 'multipleSelection') {
        return (
          <fieldset className="a2ui-fieldset" style={style}>
            <legend>{label}</legend>
            <Stack.Root gap="condensed">
              {options.map((option) => (
                <Checkbox.Root
                  key={option.value}
                  checked={selected.includes(option.value)}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? [...selected, option.value] : selected.filter((item) => item !== option.value))
                  }
                >
                  {option.label}
                </Checkbox.Root>
              ))}
            </Stack.Root>
          </fieldset>
        );
      }
      return (
        <Field.Group style={style}>
          <Text.Root as="span" id={idBase} weight="medium">
            {label}
          </Text.Root>
          <RadioGroup.Root
            aria-labelledby={idBase}
            invalid={node.isValid === false}
            value={selected[0] ?? null}
            onValueChange={(next) => setSelected(next ? [next] : [])}
          >
            {options.map((option) => (
              <RadioGroup.Item key={option.value} value={option.value}>
                {option.label}
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </Field.Group>
      );
    }

    case 'Slider': {
      const label = resolveString(node.label, node.id);
      const min = typeof node.min === 'number' && Number.isFinite(node.min) ? node.min : 0;
      const max = typeof node.max === 'number' && Number.isFinite(node.max) ? node.max : 100;
      const steps = typeof node.steps === 'number' && node.steps > 0 ? (max - min) / node.steps : undefined;
      const rawValue = resolve(node.value);
      const numeric = typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : min;
      return (
        <Field.Group style={style}>
          <Label.Root htmlFor={idBase}>{`${label} (${numeric})`}</Label.Root>
          <Slider.Root
            id={idBase}
            min={min}
            max={max}
            step={steps}
            value={numeric}
            onChange={(event) => writeBound(node.value, Number(event.currentTarget.value))}
          />
        </Field.Group>
      );
    }

    case 'DateTimeInput': {
      const label = resolveString(node.label, node.id);
      const raw = resolveString(node.value);
      const enableDate = node.enableDate === true;
      const enableTime = node.enableTime === true;
      const write = (next: { toString(): string } | null) => writeBound(node.value, next ? next.toString() : '');
      if (!enableDate && !enableTime) return null;
      return (
        <Field.Group style={style}>
          <Label.Root htmlFor={idBase}>{label}</Label.Root>
          <Field.Root id={idBase}>
            {enableDate && enableTime ? (
              <Field.DateTimeInput value={safePlainDateTime(raw)} onValueChange={write} />
            ) : enableTime ? (
              <Field.TimeInput value={safePlainTime(raw)} onValueChange={write} />
            ) : (
              <Field.DateInput value={safePlainDate(raw)} onValueChange={write} />
            )}
          </Field.Root>
        </Field.Group>
      );
    }

    default:
      return (
        <Text.Root tone="muted" style={style}>
          {copy.unknownComponent.replace('{name}', node.component)}
        </Text.Root>
      );
  }
}

export function A2uiSandbox() {
  const locale = useLocale();
  const copy = DICTIONARIES[locale].a2uiSandbox;
  const sampleIdField = useId();
  const presetIdField = useId();
  const appearanceId = useId();
  const densityId = useId();
  const editorId = useId();
  const errorId = useId();

  const [sampleId, setSampleId] = useState<A2uiSampleId>('welcome');
  const [source, setSource] = useState(() => formatA2uiSample('welcome'));
  const [presetId, setPresetId] = useState<string>(PRESETS[0]?.id ?? 'graphite');
  const [appearance, setAppearance] = useState<Appearance>('system');
  const [density, setDensity] = useState<Density>('comfortable');
  const [dataOverrides, setDataOverrides] = useState<Record<string, unknown>>({});
  const [events, setEvents] = useState<A2uiActionEvent[]>([]);
  const [lastValid, setLastValid] = useState<{ surfaces: A2uiSurfaceState[]; warnings: string[] }>(() => {
    const initial = parseA2uiMessages(formatA2uiSample('welcome'));
    return initial.ok ? { surfaces: initial.surfaces, warnings: initial.warnings } : { surfaces: [], warnings: [] };
  });

  const parsed = useMemo(() => parseA2uiMessages(source), [source]);
  if (parsed.ok && (parsed.surfaces !== lastValid.surfaces || parsed.warnings !== lastValid.warnings)) {
    setLastValid({ surfaces: parsed.surfaces, warnings: parsed.warnings });
  }

  const activeSurfaces = useMemo(() => {
    const base = parsed.ok ? parsed.surfaces : lastValid.surfaces;
    return base.map((surface) =>
      Object.hasOwn(dataOverrides, surface.id) ? { ...surface, data: dataOverrides[surface.id] } : surface,
    );
  }, [parsed, lastValid.surfaces, dataOverrides]);

  const resolvedAppearance = useResolvedAppearance(appearance);
  const preset = PRESETS.find((candidate) => candidate.id === presetId) ?? PRESETS[0];
  const overrides = preset ? preset[resolvedAppearance] : {};
  const error = parsed.ok ? null : parsed.error;
  const warnings = parsed.ok ? parsed.warnings : [];

  function loadSample(nextId: A2uiSampleId) {
    setSampleId(nextId);
    setSource(formatA2uiSample(nextId));
    setDataOverrides({});
    setEvents([]);
  }

  function handleUpdateData(surfaceId: string, pointer: string, value: unknown) {
    setDataOverrides((previous) => {
      const baseSurface = activeSurfaces.find((surface) => surface.id === surfaceId);
      const currentData = Object.hasOwn(previous, surfaceId) ? previous[surfaceId] : (baseSurface?.data ?? {});
      return { ...previous, [surfaceId]: setAtPath(currentData, pointer, value) };
    });
  }

  function handleAction(event: A2uiActionEvent) {
    setEvents((previous) => [event, ...previous.slice(0, 7)]);
  }

  const latestEvent = events[0];
  const latestAnnouncement = latestEvent
    ? copy.actionRecorded.replace('{name}', latestEvent.name).replace('{surface}', latestEvent.surfaceId)
    : '';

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
              onValueChange={(next) => {
                setSource(next);
                setDataOverrides({});
              }}
            />
          </Field.Root>
          {error ? (
            <ErrorMessage.Root id={errorId} role="alert">
              {error}
            </ErrorMessage.Root>
          ) : null}
          {warnings.length > 0 ? (
            <p className="a2ui-warnings">
              {copy.warnings.replace('{list}', warnings.join(' '))}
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
            <StringsProvider strings={TODAE_STRINGS[locale]}>
              <div lang={locale === DEFAULT_LOCALE ? undefined : DEFAULT_LOCALE}>
                {activeSurfaces.length === 0 ? (
                  <Text.Root tone="muted">{copy.emptySurface}</Text.Root>
                ) : (
                  <Stack.Root>
                    {activeSurfaces.map((surface) => {
                      const root = Object.hasOwn(surface.components, surface.rootId)
                        ? surface.components[surface.rootId]
                        : undefined;
                      if (!root) {
                        return (
                          <Text.Root key={surface.id} tone="muted">
                            {copy.emptySurface}
                          </Text.Root>
                        );
                      }
                      return (
                        <SurfaceNode
                          key={surface.id}
                          surface={surface}
                          node={root}
                          ancestors={new Set()}
                          copy={copy}
                          onUpdateData={handleUpdateData}
                          onAction={handleAction}
                        />
                      );
                    })}
                  </Stack.Root>
                )}
              </div>
            </StringsProvider>
          </ThemeProvider>

          <div className="a2ui-actions-log">
            <div className="a2ui-pane-head">
              <span className="a2ui-label">{copy.actions}</span>
              <Button.Root variant="ghost" disabled={events.length === 0} onClick={() => setEvents([])}>
                {copy.clearActions}
              </Button.Root>
            </div>
            <p className="a2ui-live" role="status" aria-live="polite">
              {latestAnnouncement}
            </p>
            {events.length === 0 ? (
              <p className="a2ui-empty">{copy.actionsEmpty}</p>
            ) : (
              <ul className="a2ui-event-list">
                {events.map((event, index) => (
                  <li key={`${event.surfaceId}:${event.name}:${events.length - index}`}>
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
