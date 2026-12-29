'use client';

import {
  Badge,
  Button,
  Card,
  Code,
  ColorPicker,
  Contents,
  Description,
  Dialog,
  ErrorMessage,
  Field,
  Fieldset,
  Form,
  Label,
  Meter,
  Progress,
  RadioGroup,
  ScrollArea,
  Separator,
  Slider,
  Stack,
  Switch,
  Text,
  ThemeProvider,
  Toast,
  createToaster,
  normalizeHex,
  parseThemeColor,
  themeOverrideStyle,
  useAnnouncer,
  useClipboard,
  useFocusHandoff,
  type LinkRenderProps,
  type ThemeColorValue,
} from '@tounsoo/todae';
import { Check, Copy, Download, KeyRound } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import styles from './WorkspaceSettings.module.css';

type DigestFrequency = 'immediate' | 'daily' | 'weekly';

type WorkspaceConfig = {
  workspaceName: string;
  domains: string[];
  accent: string;
  digest: DigestFrequency;
  requireSso: boolean;
  rateLimit: number;
};

type SettingsToast = {
  onUndo?: () => void;
  undoLabel?: string;
};

const INITIAL_CONFIG: WorkspaceConfig = {
  workspaceName: 'Northwind Studio',
  domains: ['northwind.example', 'studio.northwind.example'],
  accent: '#1d4ed8',
  digest: 'daily',
  requireSso: true,
  rateLimit: 120,
};

const API_KEYS = [
  'todae_live_9f4a21c8e0b7',
  'todae_live_3c8e74a1d5f2',
  'todae_live_7b1d90f3a4e6',
] as const;

const MIN_RATE = 10;
const MAX_RATE = 500;
const STEP_RATE = 10;
const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const SAVE_TOAST_ID = 'workspace-save';
const ROTATE_TOAST_ID = 'api-key-rotate';

function linearizeChannel(byte: number): number {
  const s = byte / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

function shiftLightness(color: ThemeColorValue, delta: number): ThemeColorValue {
  const [l, c, h] = color.components;
  const nextL = Math.min(0.98, Math.max(0.14, Number((l + delta).toFixed(4))));
  return { colorSpace: 'oklch', components: [nextL, c, h] };
}

function buildAccentOverrides(hex: string): Record<string, ThemeColorValue> {
  const accent = parseThemeColor(hex);
  if (!accent) return {};
  const useDarkInk = relativeLuminance(hex) > 0.36;
  const ink = parseThemeColor(useDarkInk ? '#0a0a0a' : '#ffffff');
  if (!ink) return {};
  return {
    'color.accent.default': accent,
    'color.accent.hover': shiftLightness(accent, useDarkInk ? 0.05 : -0.06),
    'color.accent.active': shiftLightness(accent, useDarkInk ? 0.09 : -0.1),
    'color.on-accent': ink,
  };
}

function configsEqual(a: WorkspaceConfig, b: WorkspaceConfig): boolean {
  return (
    a.workspaceName === b.workspaceName &&
    a.accent === b.accent &&
    a.digest === b.digest &&
    a.requireSso === b.requireSso &&
    a.rateLimit === b.rateLimit &&
    a.domains.length === b.domains.length &&
    a.domains.every((domain, index) => domain === b.domains[index])
  );
}

function BoxLink(props: LinkRenderProps) {
  return (
    <a
      {...props}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        props.onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        event.preventDefault();
        const heading = document.getElementById(decodeURIComponent(props.href!.slice(1)));
        const box = heading?.closest<HTMLElement>('[data-axis]');
        if (!heading || !box) return;
        const padding = parseFloat(getComputedStyle(box).scrollPaddingBlockStart) || 0;
        const margin = parseFloat(getComputedStyle(heading).scrollMarginBlockStart) || 0;
        const line = box.getBoundingClientRect().top + box.clientTop + padding + margin;
        box.scrollTop += heading.getBoundingClientRect().top - line;
      }}
    />
  );
}

export default function WorkspaceSettingsExample({ locale = 'en-US' }: { locale?: string }) {
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const generalId = `${prefix}-general`;
  const appearanceId = `${prefix}-appearance`;
  const limitsId = `${prefix}-limits`;
  const securityId = `${prefix}-security`;
  const nameInputId = `${prefix}-name`;
  const nameDescId = `${prefix}-name-desc`;
  const domainsInputId = `${prefix}-domains`;
  const domainsErrorId = `${prefix}-domains-error`;
  const accentInputId = `${prefix}-accent`;
  const accentErrorId = `${prefix}-accent-error`;
  const digestLegendId = `${prefix}-digest`;
  const rateNumberId = `${prefix}-rate-number`;
  const storageMeterId = `${prefix}-storage`;
  const exportProgressId = `${prefix}-export`;

  const [toaster] = useState(() => createToaster<SettingsToast>());
  const announce = useAnnouncer();
  const clipboard = useClipboard({ copiedMessage: '', failedMessage: '' });

  const [saved, setSaved] = useState<WorkspaceConfig>(INITIAL_CONFIG);
  const [draft, setDraft] = useState<WorkspaceConfig>(INITIAL_CONFIG);
  const [typedAccent, setTypedAccent] = useState<string | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | undefined>(undefined);
  const [rateInput, setRateInput] = useState<number | null>(INITIAL_CONFIG.rateLimit);

  const [exportState, setExportState] = useState<'idle' | 'running' | 'done'>('idle');
  const [exportProgress, setExportProgress] = useState(0);
  const exportTimersRef = useRef<number[]>([]);

  const [keyIndex, setKeyIndex] = useState(0);
  const [previousKeyIndex, setPreviousKeyIndex] = useState<number | null>(null);
  const [rotateOpen, setRotateOpen] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const rotateTriggerRef = useRef<HTMLButtonElement>(null);
  const saveBarHandoffRef = useFocusHandoff({ to: nameInputRef });

  const trimmedName = draft.workspaceName.trim();
  const nameCustomValidity =
    trimmedName.toLowerCase() === 'admin' ? 'The workspace name "admin" is reserved.' : undefined;
  const accentCustomValidity =
    typedAccent !== null && normalizeHex(typedAccent) === null
      ? 'Enter a 3- or 6-digit hex color such as #1d4ed8.'
      : undefined;
  const domainCustomValidity =
    domainError ??
    (domainInput.trim().length > 0 && !DOMAIN_PATTERN.test(domainInput.trim())
      ? `Enter a valid domain such as team.example (got "${domainInput.trim()}").`
      : undefined);

  const normalizedTypedAccent = typedAccent !== null ? normalizeHex(typedAccent) : null;
  const accentDirty =
    typedAccent !== null && (normalizedTypedAccent === null || normalizedTypedAccent !== saved.accent);
  const isDirty =
    !configsEqual(draft, saved) ||
    accentDirty ||
    rateInput !== saved.rateLimit ||
    domainInput.trim().length > 0;

  const previewOverrides = useMemo(() => buildAccentOverrides(draft.accent), [draft.accent]);
  const previewCss = useMemo(() => themeOverrideStyle(previewOverrides), [previewOverrides]);
  const activeKey = API_KEYS[keyIndex]!;

  useEffect(() => {
    return () => {
      for (const id of exportTimersRef.current) window.clearTimeout(id);
      exportTimersRef.current = [];
    };
  }, []);

  const sections = [
    { id: generalId, label: 'General' },
    { id: appearanceId, label: 'Appearance' },
    { id: limitsId, label: 'Limits and usage' },
    { id: securityId, label: 'API key' },
  ] as const;

  const commitDomain = (raw: string) => {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned) return;
    if (!DOMAIN_PATTERN.test(cleaned)) {
      setDomainError(`Enter a valid domain such as team.example (got "${cleaned}").`);
      return;
    }
    if (draft.domains.includes(cleaned)) {
      setDomainError(`"${cleaned}" is already in the allowed domains list.`);
      return;
    }
    setDomainError(undefined);
    setDraft((prev) => ({ ...prev, domains: [...prev.domains, cleaned] }));
    setDomainInput('');
  };

  const resetDraft = () => {
    formRef.current?.reset();
    setDraft(saved);
    setTypedAccent(null);
    setDomainInput('');
    setDomainError(undefined);
    setRateInput(saved.rateLimit);
    announce('Unsaved workspace changes discarded.');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const pendingDomain = domainInput.trim().toLowerCase();
    const committedDomains =
      pendingDomain && DOMAIN_PATTERN.test(pendingDomain) && !draft.domains.includes(pendingDomain)
        ? [...draft.domains, pendingDomain]
        : draft.domains;
    const resolvedAccent = normalizedTypedAccent ?? draft.accent;
    const resolvedRate = rateInput ?? draft.rateLimit;

    const previousSaved = saved;
    const committed: WorkspaceConfig = {
      ...draft,
      workspaceName: trimmedName,
      domains: committedDomains,
      accent: resolvedAccent,
      rateLimit: resolvedRate,
    };

    setSaved(committed);
    setDraft(committed);
    setTypedAccent(null);
    setDomainInput('');
    setDomainError(undefined);
    setRateInput(committed.rateLimit);

    toaster.add({
      id: SAVE_TOAST_ID,
      tone: 'success',
      title: 'Workspace settings saved',
      description: `${committed.workspaceName} (${committed.rateLimit} req/min).`,
      duration: Infinity,
      undoLabel: 'Undo save',
      onUndo: () => {
        setSaved(previousSaved);
        setDraft(previousSaved);
        setTypedAccent(null);
        setDomainInput('');
        setDomainError(undefined);
        setRateInput(previousSaved.rateLimit);
        toaster.add({ tone: 'info', title: 'Previous settings restored' });
      },
    });
  };

  const startExport = () => {
    if (exportState === 'running') return;
    for (const id of exportTimersRef.current) window.clearTimeout(id);
    exportTimersRef.current = [];
    setExportState('running');
    setExportProgress(25);
    announce('Workspace archive export started.');

    const steps = [
      { delay: 180, value: 65, done: false },
      { delay: 360, value: 100, done: true },
    ];
    for (const step of steps) {
      const timerId = window.setTimeout(() => {
        setExportProgress(step.value);
        if (step.done) {
          setExportState('done');
          toaster.add({
            tone: 'success',
            title: 'Archive ready',
            description: 'workspace-export.json (4.2 MB).',
          });
        }
      }, step.delay);
      exportTimersRef.current.push(timerId);
    }
  };

  const restorePreviousKey = () => {
    if (previousKeyIndex === null) return;
    setKeyIndex(previousKeyIndex);
    setPreviousKeyIndex(null);
    toaster.dismiss(ROTATE_TOAST_ID);
    toaster.add({ tone: 'info', title: 'Previous API key restored' });
  };

  const confirmRotateKey = () => {
    const prev = keyIndex;
    const next = (keyIndex + 1) % API_KEYS.length;
    setPreviousKeyIndex(prev);
    setKeyIndex(next);
    setRotateOpen(false);
    toaster.add({
      id: ROTATE_TOAST_ID,
      tone: 'warning',
      title: 'API key rotated',
      description: 'Update services still using the previous key.',
      duration: Infinity,
      undoLabel: 'Restore key',
      onUndo: () => {
        setKeyIndex(prev);
        setPreviousKeyIndex(null);
        toaster.add({ tone: 'info', title: 'Previous API key restored' });
      },
    });
  };

  return (
    <div className={styles.shell}>
      <div className={styles.layout}>
        <div className={styles.rail}>
          <Contents.Root label="Workspace settings sections">
            {sections.map((section) => (
              <Contents.Item key={section.id}>
                <Contents.Link href={`#${section.id}`} render={BoxLink}>
                  {section.label}
                </Contents.Link>
              </Contents.Item>
            ))}
          </Contents.Root>
        </div>

        <Form.Root ref={formRef} className={styles.main} onSubmit={handleSubmit} aria-label="Workspace settings">
          <ScrollArea.Root aria-label="Workspace settings form" className={styles.scroll}>
            <Stack.Root gap="spacious" className={styles.sections}>
              <Form.Summary />

              <Stack.Root gap="normal">
                <Text.Root as="h2" id={generalId} className={styles.sectionHeading}>
                  General
                </Text.Root>

                <Field.Group>
                  <Label.Root htmlFor={nameInputId}>Workspace name</Label.Root>
                  <Field.Root id={nameInputId} name="workspaceName" customValidity={nameCustomValidity}>
                    <Field.TextInput
                      ref={nameInputRef}
                      required
                      aria-describedby={nameDescId}
                      value={draft.workspaceName}
                      onValueChange={(value) => setDraft((prev) => ({ ...prev, workspaceName: value }))}
                    />
                  </Field.Root>
                  <Description.Root id={nameDescId}>Shown on invites and audit logs. "admin" is reserved.</Description.Root>
                  <ErrorMessage.Root />
                </Field.Group>

                <Field.Group>
                  <Label.Root htmlFor={domainsInputId}>Allowed email domains</Label.Root>
                  <Field.Root id={domainsInputId} name="domains" invalid={Boolean(domainError)} customValidity={domainCustomValidity}>
                    <Field.ChipInput
                      chips={draft.domains}
                      inputValue={domainInput}
                      aria-describedby={domainError ? domainsErrorId : undefined}
                      onInputValueChange={(value) => {
                        setDomainInput(value);
                        if (domainError) setDomainError(undefined);
                      }}
                      onCommit={commitDomain}
                      onChipRemove={(index) =>
                        setDraft((prev) => ({ ...prev, domains: prev.domains.filter((_, i) => i !== index) }))
                      }
                      placeholder="Add domain and press Enter"
                    />
                  </Field.Root>
                  {domainError ? (
                    <ErrorMessage.Root id={domainsErrorId}>{domainError}</ErrorMessage.Root>
                  ) : (
                    <ErrorMessage.Root />
                  )}
                </Field.Group>
              </Stack.Root>

              <Separator.Root />

              <Stack.Root gap="normal">
                <Text.Root as="h2" id={appearanceId} className={styles.sectionHeading}>
                  Appearance
                </Text.Root>

                <Field.Group>
                  <Label.Root htmlFor={accentInputId}>Brand accent</Label.Root>
                  <Field.Root id={accentInputId} name="accent" invalid={Boolean(accentCustomValidity)} customValidity={accentCustomValidity}>
                    <Field.Picker swatch={draft.accent}>
                      <ColorPicker.Root
                        aria-label="Brand accent color"
                        value={draft.accent}
                        onValueChange={(next) => {
                          setDraft((prev) => ({ ...prev, accent: next }));
                          setTypedAccent(null);
                        }}
                      >
                        <ColorPicker.Area />
                        <ColorPicker.Hue />
                      </ColorPicker.Root>
                    </Field.Picker>
                    <Field.TextInput
                      aria-describedby={accentCustomValidity ? accentErrorId : undefined}
                      value={typedAccent ?? draft.accent}
                      onValueChange={(next) => {
                        setTypedAccent(next);
                        const hex = normalizeHex(next);
                        if (hex) setDraft((prev) => ({ ...prev, accent: hex }));
                      }}
                      onBlur={() => {
                        if (typedAccent !== null && normalizeHex(typedAccent) !== null) {
                          setTypedAccent(null);
                        }
                      }}
                      spellCheck={false}
                    />
                  </Field.Root>
                  {accentCustomValidity ? (
                    <ErrorMessage.Root id={accentErrorId}>{accentCustomValidity}</ErrorMessage.Root>
                  ) : (
                    <ErrorMessage.Root />
                  )}
                </Field.Group>

                <ThemeProvider overrides={previewOverrides}>
                  <Card.Root className={styles.previewCard}>
                    <Stack.Root direction="row" align="center" justify="between" wrap gap="condensed">
                      <Stack.Root direction="row" align="center" gap="condensed">
                        <span className={styles.previewSwatch} aria-hidden="true" />
                        <Stack.Root gap="none">
                          <Text.Root variant="label" tone="default">
                            Live token preview
                          </Text.Root>
                          <Code.Root>{previewCss['--todae-color-accent-default'] ?? draft.accent}</Code.Root>
                        </Stack.Root>
                      </Stack.Root>
                      <Button.Root type="button" onClick={() => announce(`Previewing ${draft.accent}`)}>
                        Primary action
                      </Button.Root>
                    </Stack.Root>
                  </Card.Root>
                </ThemeProvider>

                <Fieldset.Root>
                  <Fieldset.Legend id={digestLegendId}>Notification digest</Fieldset.Legend>
                  <RadioGroup.Root
                    aria-labelledby={digestLegendId}
                    name="digest"
                    value={draft.digest}
                    onValueChange={(value) => {
                      if (value === 'immediate' || value === 'daily' || value === 'weekly') {
                        setDraft((prev) => ({ ...prev, digest: value }));
                      }
                    }}
                  >
                    <RadioGroup.Item value="immediate">Immediate alerts</RadioGroup.Item>
                    <RadioGroup.Item value="daily">Daily summary</RadioGroup.Item>
                    <RadioGroup.Item value="weekly">Weekly digest</RadioGroup.Item>
                  </RadioGroup.Root>
                </Fieldset.Root>

                <Switch.Root
                  checked={draft.requireSso}
                  onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, requireSso: checked }))}
                >
                  Require SSO for new members
                </Switch.Root>
              </Stack.Root>

              <Separator.Root />

              <Stack.Root gap="normal">
                <Text.Root as="h2" id={limitsId} className={styles.sectionHeading}>
                  Limits and usage
                </Text.Root>

                <Field.Group>
                  <Label.Root htmlFor={rateNumberId}>API rate limit (requests per minute)</Label.Root>
                  <div className={styles.sliderRow}>
                    <Slider.Root
                      aria-label="API rate limit slider"
                      aria-valuetext={`${draft.rateLimit} requests per minute`}
                      min={MIN_RATE}
                      max={MAX_RATE}
                      step={STEP_RATE}
                      value={draft.rateLimit}
                      onChange={(event) => {
                        const next = Number(event.currentTarget.value);
                        setDraft((prev) => ({ ...prev, rateLimit: next }));
                        setRateInput(next);
                      }}
                    />
                    <Field.Root id={rateNumberId} name="rateLimit">
                      <Field.Decrement />
                      <Field.NumberInput
                        required
                        value={rateInput}
                        onValueChange={(value) => {
                          setRateInput(value);
                          if (value !== null) setDraft((prev) => ({ ...prev, rateLimit: value }));
                        }}
                        min={MIN_RATE}
                        max={MAX_RATE}
                        step={STEP_RATE}
                        locale={locale}
                      />
                      <Field.Increment />
                    </Field.Root>
                  </div>
                  <ErrorMessage.Root />
                </Field.Group>

                <div className={styles.quotaBar}>
                  <Stack.Root gap="condensed" className={styles.quotaMetric}>
                    <Stack.Root direction="row" align="center" justify="between" gap="condensed">
                      <Label.Root htmlFor={storageMeterId}>Storage quota</Label.Root>
                      <Badge.Root tone="warning">72 / 100 GB</Badge.Root>
                    </Stack.Root>
                    <Meter.Root id={storageMeterId} value={72} min={0} max={100} low={60} high={85} optimum={20}>
                      72 of 100 GB used
                    </Meter.Root>
                    <Text.Root tone="muted">
                      Approaching storage limit. Clean up old exports before 85 GB.
                    </Text.Root>
                  </Stack.Root>

                  <Separator.Root orientation="vertical" className={styles.quotaDivider} />

                  <Stack.Root gap="condensed">
                    <Text.Root variant="label" tone="default">
                      Active seats
                    </Text.Root>
                    <Text.Root weight="bold">18 / 25</Text.Root>
                    <Text.Root tone="muted">
                      7 seats available
                    </Text.Root>
                  </Stack.Root>
                </div>

                <Stack.Root gap="condensed">
                  <Stack.Root direction="row" align="center" justify="between" wrap gap="condensed">
                    <Text.Root variant="label" tone="default" id={exportProgressId}>
                      Workspace archive
                    </Text.Root>
                    <Button.Root
                      type="button"
                      variant="secondary"
                      aria-disabled={exportState === 'running' || undefined}
                      onClick={startExport}
                    >
                      <Button.Icon>
                        <Download />
                      </Button.Icon>
                      {exportState === 'running' ? 'Exporting…' : exportState === 'done' ? 'Export again' : 'Export JSON archive'}
                    </Button.Root>
                  </Stack.Root>
                  {exportState !== 'idle' ? (
                    <Stack.Root gap="condensed">
                      <Progress.Root aria-labelledby={exportProgressId} value={exportProgress} max={100}>
                        {exportProgress}%
                      </Progress.Root>
                      <Text.Root tone="muted">
                        {exportState === 'done'
                          ? 'Export complete: workspace-export.json (4.2 MB).'
                          : `Packing audit logs and settings (${exportProgress}%).`}
                      </Text.Root>
                    </Stack.Root>
                  ) : null}
                </Stack.Root>
              </Stack.Root>

              <Separator.Root />

              <Stack.Root gap="normal">
                <Text.Root as="h2" id={securityId} className={styles.sectionHeading}>
                  API key
                </Text.Root>

                <div className={styles.keyRow}>
                  <Stack.Root gap="none">
                    <Text.Root variant="label" tone="default">
                      Production token
                    </Text.Root>
                    <Code.Root>{activeKey}</Code.Root>
                  </Stack.Root>

                  <Stack.Root direction="row" align="center" wrap gap="condensed">
                    <Button.Root
                      type="button"
                      variant="secondary"
                      onClick={async () => {
                        const ok = await clipboard.copy(activeKey);
                        toaster.add({
                          tone: ok ? 'success' : 'critical',
                          title: ok ? 'API key copied' : 'Copy failed',
                        });
                      }}
                    >
                      <Button.Icon>
                        {clipboard.status === 'copied' ? <Check /> : <Copy />}
                      </Button.Icon>
                      {clipboard.status === 'copied' ? 'Copied' : 'Copy key'}
                    </Button.Root>

                    {previousKeyIndex !== null ? (
                      <Button.Root type="button" variant="ghost" onClick={restorePreviousKey}>
                        Restore previous key
                      </Button.Root>
                    ) : null}

                    <Button.Root
                      ref={rotateTriggerRef}
                      type="button"
                      variant="secondary"
                      onClick={() => setRotateOpen(true)}
                    >
                      <Button.Icon>
                        <KeyRound />
                      </Button.Icon>
                      Rotate key
                    </Button.Root>
                  </Stack.Root>
                </div>
              </Stack.Root>
            </Stack.Root>
          </ScrollArea.Root>

          {isDirty ? (
            <div ref={saveBarHandoffRef} className={styles.saveBar} role="region" aria-label="Unsaved changes">
              <Text.Root variant="label" tone="default">
                You have unsaved changes
              </Text.Root>
              <Stack.Root direction="row" align="center" gap="condensed">
                <Button.Root type="button" variant="secondary" onClick={resetDraft}>
                  Reset
                </Button.Root>
                <Button.Root type="submit">
                  Save changes
                </Button.Root>
              </Stack.Root>
            </div>
          ) : null}
        </Form.Root>
      </div>

      <Dialog.Root
        role="alertdialog"
        open={rotateOpen}
        onOpenChange={setRotateOpen}
        restoreFocusRef={rotateTriggerRef}
      >
        <Dialog.Title>Rotate production API key?</Dialog.Title>
        <Dialog.Description>
          Issuing a new key replaces {activeKey}. You can restore the previous key right after rotating if a client
          still needs it.
        </Dialog.Description>
        <Dialog.Footer>
          <Dialog.Close>Cancel</Dialog.Close>
          <Button.Root variant="critical" onClick={confirmRotateKey}>
            Rotate key
          </Button.Root>
        </Dialog.Footer>
      </Dialog.Root>

      <Toast.Region toaster={toaster} placement="bottom-end">
        {(toast) => (
          <Toast.Root>
            <Toast.Title>{toast.title}</Toast.Title>
            {toast.description ? <Toast.Description>{toast.description}</Toast.Description> : null}
            {toast.onUndo ? <Toast.Action onClick={toast.onUndo}>{toast.undoLabel ?? 'Undo'}</Toast.Action> : null}
            <Toast.Close />
          </Toast.Root>
        )}
      </Toast.Region>
    </div>
  );
}
