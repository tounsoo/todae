'use client';

import {
  Badge,
  BottomSheet,
  Button,
  Code,
  DataList,
  Dialog,
  Drawer,
  EmptyState,
  ErrorMessage,
  Field,
  Form,
  Grid,
  Label,
  ScrollArea,
  Splitter,
  Stack,
  Table,
  Tabs,
  Text,
  ToggleGroup,
  useAnnouncer,
  useFocusHandoff,
  useSheetPresentation,
  type BadgeTone,
} from '@tounsoo/todae';
import { Archive, Inbox, RotateCcw } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import styles from './MasterDetail.module.css';

type IssueStatus = 'open' | 'investigating' | 'resolved';
type LayoutMode = 'auto' | 'split' | 'drawer' | 'sheet';
type Presentation = 'split' | 'drawer' | 'sheet';
type DetailTab = 'details' | 'activity';

type ActivityEntry = {
  id: string;
  at: string;
  text: string;
};

type IssueRecord = {
  id: string;
  summary: string;
  status: IssueStatus;
  owner: string;
  component: string;
  severity: 'High' | 'Medium' | 'Low';
  notes: string;
  activity: readonly ActivityEntry[];
};

type DraftFields = {
  summary: string;
  status: IssueStatus;
  owner: string;
  notes: string;
};

type PendingAction =
  | { kind: 'select'; id: string }
  | { kind: 'close-overlay' };

const COMPACT_BREAKPOINT = 640;
const DEFAULT_LIST_WIDTH = 280;

const STATUS_LABEL: Record<IssueStatus, string> = {
  open: 'Open',
  investigating: 'Investigating',
  resolved: 'Resolved',
};

const STATUS_ENTRIES = Object.entries(STATUS_LABEL) as readonly [IssueStatus, string][];

const STATUS_TONE: Record<IssueStatus, BadgeTone> = {
  open: 'warning',
  investigating: 'info',
  resolved: 'success',
};

const INITIAL_ISSUES: readonly IssueRecord[] = [
  {
    id: 'ISS-104',
    summary: 'Popover clips on 320px viewport',
    status: 'open',
    owner: 'Minji Park',
    component: 'Popover',
    severity: 'High',
    notes: 'Reproduces when the trigger sits near the inline end edge.',
    activity: [
      { id: 'a1', at: 'Today, 09:15', text: 'Reported against @tounsoo/todae 0.13.1.' },
      { id: 'a2', at: 'Today, 10:02', text: 'Assigned to Minji Park for layout check.' },
    ],
  },
  {
    id: 'ISS-108',
    summary: 'DateRangeInput ignores pasted ISO dates',
    status: 'investigating',
    owner: 'Devon Brooks',
    component: 'Field.DateRangeInput',
    severity: 'Medium',
    notes: 'Pasting "2026-12-01 – 2026-12-05" clears the end segment.',
    activity: [
      { id: 'a3', at: 'Yesterday, 16:40', text: 'Added failing unit test for en-dash separators.' },
    ],
  },
  {
    id: 'ISS-112',
    summary: 'Tree chevron misses RTL flip in Safari',
    status: 'resolved',
    owner: 'Hana Seo',
    component: 'Tree',
    severity: 'Low',
    notes: 'Fixed by switching rotate direction on :dir(rtl).',
    activity: [
      { id: 'a4', at: 'Dec 26, 14:20', text: 'Marked resolved after WebKit browser test passed.' },
    ],
  },
];

function draftFromIssue(issue: IssueRecord | null): DraftFields {
  if (!issue) return { summary: '', status: 'open', owner: '', notes: '' };
  return {
    summary: issue.summary,
    status: issue.status,
    owner: issue.owner,
    notes: issue.notes,
  };
}

export default function MasterDetailExample() {
  const summaryId = useId();
  const statusId = useId();
  const ownerId = useId();
  const notesId = useId();

  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const detailPanelRef = useRef<HTMLDivElement>(null);
  const detailHeadingRef = useRef<HTMLElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const rowButtonRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const overlayRestoreRef = useRef<HTMLElement | null>(null);
  const discardRestoreRef = useRef<HTMLElement | null>(null);

  const [items, setItems] = useState<readonly IssueRecord[]>(INITIAL_ISSUES);
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_ISSUES[0]?.id ?? null);
  const [draft, setDraft] = useState<DraftFields>(() => draftFromIssue(INITIAL_ISSUES[0] ?? null));
  const [activeTab, setActiveTab] = useState<DetailTab>('details');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('auto');
  const [containerWidth, setContainerWidth] = useState(0);
  const [listWidth, setListWidth] = useState(DEFAULT_LIST_WIDTH);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const announce = useAnnouncer();
  const { isSheet } = useSheetPresentation();

  const autoPresentation: Presentation = isSheet
    ? 'sheet'
    : containerWidth > 0 && containerWidth < COMPACT_BREAKPOINT
      ? 'drawer'
      : 'split';

  const presentation: Presentation = layoutMode !== 'auto' ? layoutMode : autoPresentation;
  const isSplit = presentation === 'split';

  if (isSplit && overlayOpen) setOverlayOpen(false);

  const selected = items.find((item) => item.id === selectedId) ?? null;

  const dirty =
    selected !== null &&
    (draft.summary !== selected.summary ||
      draft.status !== selected.status ||
      draft.owner !== selected.owner ||
      draft.notes !== selected.notes);

  const detailHandoffTargetRef = useRef<HTMLElement | null>(null);
  const detailHandoff = useFocusHandoff({ to: detailHandoffTargetRef });

  useLayoutEffect(() => {
    detailHandoffTargetRef.current =
      items.length === 0 ? resetButtonRef.current : detailHeadingRef.current;
  }, [items.length, selectedId, isSplit]);

  const prevPresentationRef = useRef<Presentation>(presentation);
  const splitHadFocusRef = useRef(false);

  const rowButtonOf = (id: string | null) => (id ? (rowButtonRefs.current.get(id) ?? null) : null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setContainerWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const prev = prevPresentationRef.current;
    prevPresentationRef.current = presentation;
    if (prev !== 'split' || isSplit || overlayOpen) return;
    const active = containerRef.current?.ownerDocument.activeElement;
    const inHiddenSplit =
      splitHadFocusRef.current ||
      active === handleRef.current ||
      Boolean(active && detailPanelRef.current?.contains(active));
    splitHadFocusRef.current = false;
    if (!inHiddenSplit) return;
    const target = rowButtonOf(selectedId) ?? resetButtonRef.current;
    target?.focus();
  }, [isSplit, overlayOpen, presentation, selectedId]);

  const overlayRestoreTarget = items.length === 0 ? resetButtonRef : overlayRestoreRef;

  const commitSelection = (id: string) => {
    const next = items.find((item) => item.id === id) ?? null;
    setSelectedId(id);
    setDraft(draftFromIssue(next));
    overlayRestoreRef.current = rowButtonOf(id);
    if (!isSplit) setOverlayOpen(true);
    if (next) announce(`Selected ${next.id}, ${next.summary}`);
  };

  const requestSelect = (id: string) => {
    if (id === selectedId) {
      if (!isSplit) {
        overlayRestoreRef.current = rowButtonOf(id);
        setOverlayOpen(true);
      }
      return;
    }
    if (dirty) {
      discardRestoreRef.current = null;
      setPendingAction({ kind: 'select', id });
      return;
    }
    commitSelection(id);
  };

  const handleOverlayOpenChange = (open: boolean) => {
    if (open) {
      setOverlayOpen(true);
      return;
    }
    if (dirty) {
      discardRestoreRef.current = null;
      setPendingAction({ kind: 'close-overlay' });
      return;
    }
    setOverlayOpen(false);
  };

  const confirmDiscard = () => {
    const action = pendingAction;
    if (!action) return;
    if (action.kind === 'select') {
      discardRestoreRef.current = isSplit ? detailHeadingRef.current : null;
      setPendingAction(null);
      commitSelection(action.id);
      announce('Discarded unsaved changes');
      return;
    }
    discardRestoreRef.current = overlayRestoreTarget.current;
    setPendingAction(null);
    setDraft(draftFromIssue(selected));
    setOverlayOpen(false);
    announce('Discarded unsaved changes');
  };

  const handleLayoutChange = (nextMode: string | null) => {
    if (!nextMode) return;
    const mode = nextMode as LayoutMode;
    setLayoutMode(mode);
    const nextPresentation = mode === 'auto' ? autoPresentation : mode;
    if (nextPresentation === 'split') {
      setOverlayOpen(false);
    } else if (selected && (mode !== 'auto' || overlayOpen || dirty)) {
      overlayRestoreRef.current = rowButtonOf(selected.id);
      setOverlayOpen(true);
    }
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !dirty) return;
    const nextSummary = draft.summary.trim();
    if (!nextSummary) return;
    const nextOwner = draft.owner.trim() || selected.owner;
    const entry: ActivityEntry = {
      id: `a-${Date.now()}`,
      at: 'Just now',
      text: `Updated status to ${STATUS_LABEL[draft.status]} and saved details.`,
    };
    setItems((prev) =>
      prev.map((item) =>
        item.id === selected.id
          ? {
              ...item,
              summary: nextSummary,
              status: draft.status,
              owner: nextOwner,
              notes: draft.notes,
              activity: [entry, ...item.activity],
            }
          : item,
      ),
    );
    setDraft({
      summary: nextSummary,
      status: draft.status,
      owner: nextOwner,
      notes: draft.notes,
    });
    announce(`Saved changes to ${selected.id}`);
  };

  const handleRevert = () => {
    if (!selected || !dirty) return;
    setDraft(draftFromIssue(selected));
    announce(`Reverted edits to ${selected.id}`);
  };

  const handleArchive = () => {
    if (!selected) return;
    const idx = items.findIndex((item) => item.id === selected.id);
    const remaining = items.filter((item) => item.id !== selected.id);
    const next = remaining[idx] ?? remaining[idx - 1] ?? null;

    setItems(remaining);
    setSelectedId(next?.id ?? null);
    setDraft(draftFromIssue(next));

    if (!isSplit) {
      overlayRestoreRef.current = next ? rowButtonOf(next.id) : resetButtonRef.current;
      setOverlayOpen(false);
    }

    announce(
      next
        ? `Archived ${selected.id}. Now viewing ${next.id}, ${next.summary}.`
        : `Archived ${selected.id}. Queue is empty.`,
    );
  };

  const handleResetQueue = () => {
    const first = INITIAL_ISSUES[0] ?? null;
    setItems(INITIAL_ISSUES);
    setSelectedId(first?.id ?? null);
    setDraft(draftFromIssue(first));
    announce('Restored sample triage queue');
  };

  const renderMasterList = () => (
    <div className={styles.listPane}>
      <div className={styles.listHeader}>
        <Text.Root as="h3" weight="medium">
          Triage queue
        </Text.Root>
        <Badge.Root tone="neutral">{items.length}</Badge.Root>
      </div>
      {items.length === 0 ? (
        <div className={styles.emptyStatePane}>
          <EmptyState.Root>
            <EmptyState.Icon>
              <Inbox />
            </EmptyState.Icon>
            <EmptyState.Title as="h3">Queue cleared</EmptyState.Title>
            <EmptyState.Description>Every issue in this view has been archived.</EmptyState.Description>
            <EmptyState.Actions>
              <Button.Root ref={resetButtonRef} variant="secondary" onClick={handleResetQueue}>
                <Button.Icon>
                  <RotateCcw />
                </Button.Icon>
                Restore sample issues
              </Button.Root>
            </EmptyState.Actions>
          </EmptyState.Root>
        </div>
      ) : (
        <ScrollArea.Root className={styles.listScroll} aria-label="Triage queue list">
          <Table.Root>
            <Table.Head>
              <Table.Row>
                <Table.HeaderCell scope="col">Issue</Table.HeaderCell>
                <Table.HeaderCell scope="col">Status</Table.HeaderCell>
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {items.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <Table.Row key={item.id} selected={isSelected}>
                    <Table.HeaderCell scope="row">
                      <button
                        type="button"
                        ref={(node) => {
                          rowButtonRefs.current.set(item.id, node);
                        }}
                        className={styles.rowButton}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => requestSelect(item.id)}
                      >
                        <Text.Root variant="label" tone="default">
                          {item.id}
                        </Text.Root>
                        <Text.Root weight="medium">{item.summary}</Text.Root>
                      </button>
                    </Table.HeaderCell>
                    <Table.Cell>
                      <Badge.Root tone={STATUS_TONE[item.status]}>{STATUS_LABEL[item.status]}</Badge.Root>
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Root>
        </ScrollArea.Root>
      )}
    </div>
  );

  const renderInspectorBody = () => {
    if (!selected) {
      return (
        <EmptyState.Root>
          <EmptyState.Icon>
            <Inbox />
          </EmptyState.Icon>
          <EmptyState.Title as="h3">No issue selected</EmptyState.Title>
          <EmptyState.Description>Choose a row from the queue to inspect or edit it.</EmptyState.Description>
        </EmptyState.Root>
      );
    }

    return (
      <Stack.Root key={selected.id} ref={detailHandoff} gap="normal">
        <Stack.Root direction="row" justify="between" align="center" gap="condensed">
          <Stack.Root direction="row" align="center" gap="condensed">
            <Code.Root>{selected.id}</Code.Root>
            <Badge.Root tone={STATUS_TONE[selected.status]}>{STATUS_LABEL[selected.status]}</Badge.Root>
            {dirty ? <Badge.Root tone="warning">Unsaved</Badge.Root> : null}
          </Stack.Root>
          <Button.Root variant="ghost" onClick={handleArchive}>
            <Button.Icon>
              <Archive />
            </Button.Icon>
            Archive
          </Button.Root>
        </Stack.Root>

        <Tabs.Root value={activeTab} onValueChange={(next) => setActiveTab(next as DetailTab)}>
          <Tabs.List aria-label="Inspector sections">
            <Tabs.Tab value="details">Details</Tabs.Tab>
            <Tabs.Tab value="activity">Activity ({selected.activity.length})</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="details">
            <Stack.Root gap="normal">
              <DataList.Root aria-label="Issue metadata" minItemSize="10rem">
                <DataList.Item>
                  <DataList.Term>Component</DataList.Term>
                  <DataList.Details>
                    <Code.Root>{selected.component}</Code.Root>
                  </DataList.Details>
                </DataList.Item>
                <DataList.Item>
                  <DataList.Term>Severity</DataList.Term>
                  <DataList.Details>{selected.severity}</DataList.Details>
                </DataList.Item>
              </DataList.Root>

              <Form.Root onSubmit={handleSave} aria-label={`Edit ${selected.id}`}>
                <Stack.Root gap="condensed">
                  <Field.Group>
                    <Label.Root htmlFor={summaryId}>Summary</Label.Root>
                    <Field.Root id={summaryId} name="summary">
                      <Field.TextInput
                        required
                        pattern=".*\S.*"
                        value={draft.summary}
                        onValueChange={(value) => setDraft((prev) => ({ ...prev, summary: value }))}
                      />
                    </Field.Root>
                    <ErrorMessage.Root>
                      {(error) =>
                        error.kind === 'valueMissing' || error.kind === 'patternMismatch'
                          ? 'Enter a summary before saving.'
                          : error.message
                      }
                    </ErrorMessage.Root>
                  </Field.Group>

                  <Grid.Root minItemSize="10rem">
                    <Field.Group>
                      <Label.Root htmlFor={statusId}>Status</Label.Root>
                      <Field.Root id={statusId} name="status">
                        <Field.Select
                          value={draft.status}
                          onValueChange={(value) => setDraft((prev) => ({ ...prev, status: value as IssueStatus }))}
                        >
                          {STATUS_ENTRIES.map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Field.Select>
                      </Field.Root>
                    </Field.Group>

                    <Field.Group>
                      <Label.Root htmlFor={ownerId}>Owner</Label.Root>
                      <Field.Root id={ownerId} name="owner">
                        <Field.TextInput
                          value={draft.owner}
                          onValueChange={(value) => setDraft((prev) => ({ ...prev, owner: value }))}
                        />
                      </Field.Root>
                    </Field.Group>
                  </Grid.Root>

                  <Field.Group>
                    <Label.Root htmlFor={notesId}>Notes</Label.Root>
                    <Field.Root id={notesId} name="notes">
                      <Field.Textarea
                        rows={3}
                        value={draft.notes}
                        onValueChange={(value) => setDraft((prev) => ({ ...prev, notes: value }))}
                      />
                    </Field.Root>
                  </Field.Group>

                  <Stack.Root direction="row" gap="condensed">
                    <Button.Root type="submit" aria-disabled={!dirty || undefined}>
                      Save
                    </Button.Root>
                    <Button.Root
                      type="button"
                      variant="secondary"
                      aria-disabled={!dirty || undefined}
                      onClick={handleRevert}
                    >
                      Revert
                    </Button.Root>
                  </Stack.Root>
                </Stack.Root>
              </Form.Root>
            </Stack.Root>
          </Tabs.Panel>

          <Tabs.Panel value="activity">
            <ul className={styles.activityList} aria-label="Activity log">
              {selected.activity.map((entry) => (
                <li key={entry.id} className={styles.activityItem}>
                  <Stack.Root gap="condensed">
                    <Text.Root variant="label" tone="muted">
                      {entry.at}
                    </Text.Root>
                    <Text.Root>{entry.text}</Text.Root>
                  </Stack.Root>
                </li>
              ))}
            </ul>
          </Tabs.Panel>
        </Tabs.Root>
      </Stack.Root>
    );
  };

  const overlayTitle = selected ? selected.summary : 'Issue details';

  return (
    <Stack.Root ref={containerRef} className={styles.workspace} gap="normal">
      <Stack.Root direction="row" justify="between" align="center" gap="condensed" wrap>
        <Text.Root variant="label" tone="muted">
          Active presentation: {presentation}
        </Text.Root>
        <ToggleGroup.Root
          required
          aria-label="Master-detail layout mode"
          value={layoutMode}
          onValueChange={handleLayoutChange}
        >
          <ToggleGroup.Item value="auto">Auto</ToggleGroup.Item>
          <ToggleGroup.Item value="split">Split</ToggleGroup.Item>
          <ToggleGroup.Item value="drawer">Drawer</ToggleGroup.Item>
          <ToggleGroup.Item value="sheet">Sheet</ToggleGroup.Item>
        </ToggleGroup.Root>
      </Stack.Root>

      <Splitter.Root
        className={styles.frame}
        show={isSplit ? 'both' : 'start'}
        value={listWidth}
        onValueChange={setListWidth}
        min={220}
        max={400}
      >
        <Splitter.Panel>{renderMasterList()}</Splitter.Panel>
        <Splitter.Handle ref={handleRef} aria-label="Resize queue and inspector panes" />
        <Splitter.Panel
          ref={detailPanelRef}
          onFocusCapture={() => {
            splitHadFocusRef.current = true;
          }}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              splitHadFocusRef.current = false;
            }
          }}
        >
          {isSplit ? (
            <ScrollArea.Root className={styles.detailScroll} aria-label="Issue inspector">
              <div className={styles.detailPane}>
                <Text.Root
                  ref={detailHeadingRef}
                  as="h3"
                  weight="medium"
                  tabIndex={-1}
                  className={styles.detailHeading}
                >
                  {selected ? selected.summary : 'Inspector'}
                </Text.Root>
                {renderInspectorBody()}
              </div>
            </ScrollArea.Root>
          ) : null}
        </Splitter.Panel>
      </Splitter.Root>

      <Drawer.Root
        side="end"
        open={presentation === 'drawer' && overlayOpen && selected !== null}
        onOpenChange={handleOverlayOpenChange}
        restoreFocusRef={overlayRestoreTarget}
      >
        <Drawer.Header>
          <Drawer.Title>{overlayTitle}</Drawer.Title>
          <Drawer.Close />
        </Drawer.Header>
        <Drawer.Body>{presentation === 'drawer' ? renderInspectorBody() : null}</Drawer.Body>
      </Drawer.Root>

      <BottomSheet.Root
        open={presentation === 'sheet' && overlayOpen && selected !== null}
        onOpenChange={handleOverlayOpenChange}
        snapPoints={['mid', 'full']}
        defaultSnap="full"
        restoreFocusRef={overlayRestoreTarget}
      >
        <BottomSheet.Header>
          <BottomSheet.Title>{overlayTitle}</BottomSheet.Title>
          <BottomSheet.Close />
        </BottomSheet.Header>
        <BottomSheet.Body>{presentation === 'sheet' ? renderInspectorBody() : null}</BottomSheet.Body>
      </BottomSheet.Root>

      <Dialog.Root
        role="alertdialog"
        open={pendingAction !== null}
        restoreFocusRef={discardRestoreRef}
        onOpenChange={(open) => {
          if (!open) {
            discardRestoreRef.current = null;
            setPendingAction(null);
          }
        }}
      >
        <Dialog.Title>Discard unsaved changes?</Dialog.Title>
        <Dialog.Description>
          {selected
            ? `You have unsaved edits on ${selected.id}. Discarding them will revert your changes.`
            : 'Discarding will revert your unsaved changes.'}
        </Dialog.Description>
        <Dialog.Footer>
          <Dialog.Close>Keep editing</Dialog.Close>
          <Button.Root onClick={confirmDiscard}>Discard changes</Button.Root>
        </Dialog.Footer>
      </Dialog.Root>
    </Stack.Root>
  );
}
