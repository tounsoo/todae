'use client';

import {
  Button,
  Card,
  Checkbox,
  Dialog,
  Field,
  Fieldset,
  Label,
  OptionList,
  Popover,
  RadioGroup,
  Separator,
  Slider,
  Stack,
  Tabs,
  Text,
  ToggleGroup,
  useCombobox,
} from '@tounsoo/todae';
import { Calendar, Check, CircleUser, Plus, Search, X, type LucideIcon } from 'lucide-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import {
  extractBindingPath,
  resolveActionEvent,
  resolveDynamicValue,
  type A2uiActionEvent,
  type A2uiChildRef,
  type A2uiComponent,
  type A2uiSurfaceState,
} from '../../lib/a2ui/interpreter';
import type { Locale } from '../../lib/i18n/config';
import type { Dictionary } from '../../lib/i18n/dictionaries';

export const MAX_RENDER_NODES = 250;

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

function grow(weight: unknown): CSSProperties | undefined {
  return typeof weight === 'number' && Number.isFinite(weight) ? { flexGrow: weight } : undefined;
}

function justifyOf(value: unknown): (typeof JUSTIFY)[keyof typeof JUSTIFY] | undefined {
  return typeof value === 'string' && Object.hasOwn(JUSTIFY, value)
    ? JUSTIFY[value as keyof typeof JUSTIFY]
    : undefined;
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
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return undefined;
    return trimmed;
  }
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

function normalizeOptions(
  raw: unknown,
  resolve: (value: unknown) => unknown,
): { label: string; value: string }[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: { label: string; value: string }[] = [];
  for (const item of raw) {
    if (typeof item === 'object' && item !== null && 'value' in item && typeof item.value === 'string') {
      if (seen.has(item.value)) continue;
      seen.add(item.value);
      const rawLabel = 'label' in item ? resolve(item.label) : undefined;
      const label = typeof rawLabel === 'string' && rawLabel.trim() !== '' ? rawLabel : item.value;
      result.push({ label, value: item.value });
    }
  }
  return result;
}

type ComboboxWiring = ReturnType<typeof useCombobox>;

function FilteredComboboxShell({
  label,
  invalid,
  cb,
  input,
}: {
  label: string;
  invalid: boolean;
  cb: ComboboxWiring;
  input: ReactNode;
}) {
  return (
    <>
      <Field.Group>
        <Label.Root {...cb.getLabelProps()}>{label}</Label.Root>
        <Field.Root {...cb.getAnchorProps()} invalid={invalid}>
          {input}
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

function FilteredSingleChoices({
  label,
  invalid,
  options,
  value,
  setValue,
}: {
  label: string;
  invalid: boolean;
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
  return <FilteredComboboxShell label={label} invalid={invalid} cb={cb} input={<Field.TextInput {...cb.getInputProps()} />} />;
}

function FilteredMultipleChoices({
  label,
  invalid,
  options,
  value,
  setValue,
}: {
  label: string;
  invalid: boolean;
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
  return <FilteredComboboxShell label={label} invalid={invalid} cb={cb} input={<Field.ChipInput {...cb.getChipInputProps()} />} />;
}

function FilteredChoices({
  label,
  variant,
  invalid,
  options,
  value,
  setValue,
}: {
  label: string;
  variant?: string;
  invalid: boolean;
  options: { label: string; value: string }[];
  value: string[];
  setValue: (next: string[]) => void;
}) {
  if (variant === 'multipleSelection') {
    return <FilteredMultipleChoices label={label} invalid={invalid} options={options} value={value} setValue={setValue} />;
  }
  return <FilteredSingleChoices label={label} invalid={invalid} options={options} value={value} setValue={setValue} />;
}

function TabsNode({
  label,
  tabs,
  style,
  renderChild,
}: {
  label: string;
  tabs: readonly { title: string; child: unknown }[];
  style?: CSSProperties;
  renderChild: (ref: unknown, key: string) => ReactNode;
}) {
  const [selected, setSelected] = useState(0);
  const clamped = Math.min(selected, Math.max(0, tabs.length - 1));
  return (
    <Tabs.Root value={String(clamped)} onValueChange={(next) => setSelected(Number(next))} style={style}>
      <Tabs.List aria-label={label}>
        {tabs.map((tab, index) => (
          <Tabs.Tab key={index} value={String(index)}>
            {tab.title}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {tabs.map((tab, index) => (
        <Tabs.Panel key={index} value={String(index)} className="a2ui-tab-panel">
          {renderChild(tab.child, `tab-child:${index}`)}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

function ModalNode({
  title,
  triggerIsButton,
  style,
  renderTrigger,
  content,
}: {
  title: string;
  triggerIsButton: boolean;
  style?: CSSProperties;
  renderTrigger: (openDialog: () => void) => ReactNode;
  content: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const openDialog = () => setOpen(true);
  return (
    <>
      {triggerIsButton ? (
        renderTrigger(openDialog)
      ) : (
        <Button.Root variant="ghost" aria-haspopup="dialog" style={style} onClick={openDialog}>
          {renderTrigger(openDialog)}
        </Button.Root>
      )}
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

function resolveRefTarget(ref: unknown, fallbackBase?: string): { id: string; basePath?: string } | null {
  if (typeof ref === 'string') return { id: ref, basePath: fallbackBase };
  if (typeof ref === 'object' && ref !== null && 'id' in ref && typeof (ref as A2uiChildRef & { id: unknown }).id === 'string') {
    const typed = ref as { id: string; basePath?: string };
    return { id: typed.id, basePath: typeof typed.basePath === 'string' ? typed.basePath : fallbackBase };
  }
  return null;
}

export function SurfaceNode({
  surface,
  node,
  basePath,
  ancestors,
  budget,
  locale,
  copy,
  inButton = false,
  onActivate,
  hasPopup,
  onUpdateData,
  onAction,
}: {
  surface: A2uiSurfaceState;
  node: A2uiComponent;
  basePath?: string;
  ancestors: ReadonlySet<string>;
  budget: { remaining: number };
  locale: Locale;
  copy: Dictionary['a2uiSandbox'];
  inButton?: boolean;
  onActivate?: () => void;
  hasPopup?: 'dialog';
  onUpdateData: (surfaceId: string, pointer: string, value: unknown) => void;
  onAction: (event: A2uiActionEvent) => void;
}) {
  const idBase = useId();
  if (budget.remaining <= 0) return null;
  budget.remaining -= 1;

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

  const renderRef = (
    ref: unknown,
    key: string,
    opts?: { inButton?: boolean; onActivate?: () => void; hasPopup?: 'dialog' },
  ): ReactNode => {
    const target = resolveRefTarget(ref, basePath);
    if (!target) return null;
    if (nextAncestors.has(target.id)) {
      return (
        <Text.Root key={key} tone="muted" lang={locale}>
          {copy.cycleDetected.replace('{id}', target.id)}
        </Text.Root>
      );
    }
    const child = Object.hasOwn(surface.components, target.id) ? surface.components[target.id] : undefined;
    if (!child) return null;
    return (
      <SurfaceNode
        key={key}
        surface={surface}
        node={child}
        basePath={target.basePath}
        ancestors={nextAncestors}
        budget={budget}
        locale={locale}
        copy={copy}
        inButton={opts?.inButton ?? inButton}
        onActivate={opts?.onActivate}
        hasPopup={opts?.hasPopup}
        onUpdateData={onUpdateData}
        onAction={onAction}
      />
    );
  };

  const style = grow(node.weight);

  switch (node.component) {
    case 'Text': {
      const content = resolveString(node.text);
      if (inButton) return <span style={style}>{content}</span>;
      return (
        <Text.Root tone={node.variant === 'caption' ? 'muted' : 'default'} style={style}>
          {content}
        </Text.Root>
      );
    }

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
          <audio controls src={src} aria-label={description || undefined} />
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
        ? node.tabs
            .filter((entry): entry is { title?: unknown; child?: unknown } => typeof entry === 'object' && entry !== null)
            .map((entry, index) => ({ title: resolveString(entry.title, `Tab ${index + 1}`), child: entry.child }))
        : [];
      if (tabs.length === 0) return null;
      return (
        <TabsNode
          label={resolveString(node.label, 'Tabs')}
          tabs={tabs}
          style={style}
          renderChild={(ref, key) => renderRef(ref, `${node.id}:${key}`)}
        />
      );
    }

    case 'Modal': {
      const triggerTarget = resolveRefTarget(node.trigger, basePath);
      const triggerNode =
        triggerTarget && Object.hasOwn(surface.components, triggerTarget.id)
          ? surface.components[triggerTarget.id]
          : undefined;
      const triggerIsButton = triggerNode?.component === 'Button';
      return (
        <ModalNode
          title={resolveString(node.title, 'Dialog')}
          triggerIsButton={triggerIsButton}
          style={style}
          renderTrigger={(openDialog) =>
            renderRef(
              node.trigger,
              `${node.id}:trigger`,
              triggerIsButton ? { onActivate: openDialog, hasPopup: 'dialog' } : { inButton: true },
            )
          }
          content={renderRef(node.content, `${node.id}:content`, { inButton: false })}
        />
      );
    }

    case 'Divider':
      return <Separator.Root orientation={node.axis === 'vertical' ? 'vertical' : 'horizontal'} style={style} />;

    case 'Button': {
      const variant = node.variant === 'primary' ? 'primary' : node.variant === 'borderless' ? 'ghost' : 'secondary';
      return (
        <Button.Root
          variant={variant}
          aria-haspopup={hasPopup}
          style={style}
          onClick={() => {
            onActivate?.();
            const event = resolveActionEvent(node.action, surface.id, surface.data, basePath);
            if (event) onAction(event);
          }}
        >
          {renderRef(node.child, `${node.id}:child`, { inButton: true })}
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
      const options = normalizeOptions(resolve(node.options), resolve);
      const rawSelected = resolve(node.value);
      const selected = Array.isArray(rawSelected)
        ? rawSelected.filter((item): item is string => typeof item === 'string')
        : [];
      const setSelected = (next: string[]) => writeBound(node.value, next);
      const variant = typeof node.variant === 'string' ? node.variant : undefined;
      const invalid = node.isValid === false;

      if (node.filterable === true) {
        return (
          <div style={style}>
            <FilteredChoices
              label={label}
              variant={variant}
              invalid={invalid}
              options={options}
              value={selected}
              setValue={setSelected}
            />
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
          <Fieldset.Root style={style}>
            <Fieldset.Legend>{label}</Fieldset.Legend>
            <Stack.Root gap="condensed">
              {options.map((option) => (
                <Checkbox.Root
                  key={option.value}
                  invalid={invalid}
                  checked={selected.includes(option.value)}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? [...selected, option.value] : selected.filter((item) => item !== option.value))
                  }
                >
                  {option.label}
                </Checkbox.Root>
              ))}
            </Stack.Root>
          </Fieldset.Root>
        );
      }
      return (
        <Field.Group style={style}>
          <Text.Root as="span" id={idBase} weight="medium">
            {label}
          </Text.Root>
          <RadioGroup.Root
            aria-labelledby={idBase}
            invalid={invalid}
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
      const step =
        typeof node.steps === 'number' && Number.isFinite(node.steps) && node.steps > 0 && max > min
          ? (max - min) / node.steps
          : undefined;
      const rawValue = resolve(node.value);
      const numeric = typeof rawValue === 'number' && Number.isFinite(rawValue) ? rawValue : min;
      return (
        <Field.Group style={style}>
          <Label.Root htmlFor={idBase}>{`${label} (${numeric})`}</Label.Root>
          <Slider.Root
            id={idBase}
            min={min}
            max={max}
            step={step}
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
          <Field.Root id={idBase} invalid={node.isValid === false}>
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
        <Text.Root tone="muted" lang={locale} style={style}>
          {copy.unknownComponent.replace('{name}', node.component)}
        </Text.Root>
      );
  }
}
