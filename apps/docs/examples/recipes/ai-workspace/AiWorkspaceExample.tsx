'use client';

import {
  Badge,
  Button,
  Card,
  Code,
  CodeBlock,
  Conversation,
  Drilldown,
  Field,
  Label,
  Message,
  Splitter,
  Stack,
  Tabs,
  Text,
  ToggleGroup,
  useStreamingStatus,
  type BadgeTone,
  type StreamingPhase,
} from '@tounsoo/todae';
import { ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import styles from './AiWorkspace.module.css';

type LayoutMode = 'auto' | 'split' | 'compact';
type ArtifactTab = 'preview' | 'code' | 'checks';

type WorkspaceMessage = {
  id: string;
  from: 'user' | 'assistant';
  text: string;
  artifactTab?: ArtifactTab;
  streaming?: boolean;
};

type CheckItem = {
  name: string;
  status: string;
  tone: BadgeTone;
};

const COMPACT_BREAKPOINT = 640;
const DEFAULT_PANE_SIZE = 320;
const MIN_PANE_SIZE = 220;
const MAX_PANE_SIZE = 480;
const MIN_ARTIFACT_WIDTH = 220;

const INITIAL_MESSAGES: readonly WorkspaceMessage[] = [
  {
    id: 'm1',
    from: 'user',
    text: 'Draft a status card component using Todae tokens and verify contrast.',
  },
  {
    id: 'm2',
    from: 'assistant',
    text: 'Generated ReleaseStatusCard with semantic tokens and passed APCA contrast checks.',
    artifactTab: 'code',
  },
];

const INITIAL_CODE = `import { Badge, Card, Stack, Text } from '@tounsoo/todae';

export function ReleaseStatusCard({ version }: { version: string }) {
  return (
    <Card.Root>
      <Card.Body>
        <Stack.Root direction="row" justify="between" align="center">
          <Text.Root weight="medium">{version}</Text.Root>
          <Badge.Root tone="success">Ready</Badge.Root>
        </Stack.Root>
      </Card.Body>
    </Card.Root>
  );
}`;

const INITIAL_CHECKS: readonly CheckItem[] = [
  { name: 'APCA text contrast', status: 'Lc 74', tone: 'success' },
  { name: 'Keyboard focus rings', status: 'Unclipped', tone: 'success' },
  { name: 'Bundle ceiling', status: '5.3 kB gzip', tone: 'success' },
];

export default function AiWorkspaceExample() {
  const composerId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const lastOpenSizeRef = useRef(DEFAULT_PANE_SIZE);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [layoutMode, setLayoutMode] = useState<LayoutMode>('auto');
  const [containerWidth, setContainerWidth] = useState(0);
  const [paneSize, setPaneSize] = useState(DEFAULT_PANE_SIZE);
  const [drillStack, setDrillStack] = useState<readonly string[]>(['chat']);
  const [activeTab, setActiveTab] = useState<ArtifactTab>('preview');
  const [messages, setMessages] = useState<readonly WorkspaceMessage[]>(INITIAL_MESSAGES);
  const [draft, setDraft] = useState('');
  const [phase, setPhase] = useState<StreamingPhase>('idle');
  const [revision, setRevision] = useState(1);

  const streaming = phase === 'streaming';
  const isCompact =
    layoutMode === 'compact' || (layoutMode === 'auto' && containerWidth > 0 && containerWidth < COMPACT_BREAKPOINT);

  const streamingStatus = useStreamingStatus({
    status: phase,
    startedMessage: 'Generating workspace update',
    completeMessage: 'Workspace artifact updated',
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setContainerWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const handlePaneSizeChange = (next: number) => {
    if (next >= MIN_PANE_SIZE) lastOpenSizeRef.current = next;
    setPaneSize(next);
  };

  const openArtifact = (tab: ArtifactTab) => {
    setActiveTab(tab);
    if (isCompact) return;
    if (containerWidth > 0 && containerWidth - paneSize < MIN_ARTIFACT_WIDTH) {
      const target = Math.max(MIN_PANE_SIZE, Math.min(DEFAULT_PANE_SIZE, containerWidth - MIN_ARTIFACT_WIDTH));
      lastOpenSizeRef.current = target;
      setPaneSize(target);
    }
  };

  const restoreChatPane = () => {
    setPaneSize(Math.max(MIN_PANE_SIZE, lastOpenSizeRef.current));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const prompt = draft.trim();
    if (!prompt || streaming || timerRef.current !== null) return;
    const nextRev = revision + 1;
    const replyId = `m-${nextRev}-reply`;
    setDraft('');
    setPhase('streaming');
    setMessages((prev) => [
      ...prev,
      { id: `m-${nextRev}-user`, from: 'user', text: prompt },
      { id: replyId, from: 'assistant', text: 'Updating artifact preview and running checks…', streaming: true },
    ]);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setRevision(nextRev);
      setMessages((prev) =>
        prev.map((item) =>
          item.id === replyId
            ? {
                ...item,
                text: `Updated artifact to revision ${nextRev} for "${prompt}".`,
                artifactTab: 'preview',
                streaming: false,
              }
            : item,
        ),
      );
      setPhase('complete');
    }, 900);
  };

  const chatPane = (
    <div className={styles.pane}>
      <Conversation.Root announceMessages={false} className={styles.conversation}>
        <Conversation.Viewport aria-label="Workspace conversation">
          <Conversation.Content {...streamingStatus.getRegionProps()}>
            {messages.map((item) => (
              <Message.Root key={item.id} from={item.from} streaming={item.streaming}>
                <Message.Content>{item.text}</Message.Content>
                {item.artifactTab && !item.streaming && (
                  <Message.Actions>
                    {isCompact ? (
                      <Drilldown.Trigger
                        value="artifact"
                        variant="ghost"
                        onClick={() => setActiveTab(item.artifactTab!)}
                      >
                        {`Open ${item.artifactTab}`}
                      </Drilldown.Trigger>
                    ) : (
                      <Button.Root variant="ghost" onClick={() => openArtifact(item.artifactTab!)}>
                        {`Open ${item.artifactTab}`}
                      </Button.Root>
                    )}
                  </Message.Actions>
                )}
              </Message.Root>
            ))}
          </Conversation.Content>
        </Conversation.Viewport>
        <Conversation.ScrollButton />
      </Conversation.Root>

      <form className={styles.composer} onSubmit={handleSubmit}>
        <Field.Group>
          <Label.Root htmlFor={composerId}>Prompt</Label.Root>
          <Field.Root id={composerId}>
            <Field.Textarea
              rows={2}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask to refine the artifact…"
            />
          </Field.Root>
        </Field.Group>
        <Stack.Root direction="row" gap="condensed" align="center" justify="between" wrap>
          {isCompact ? (
            <Drilldown.Trigger value="artifact" variant="secondary">
              Inspect artifact
              <Button.Icon>
                <ChevronRight />
              </Button.Icon>
            </Drilldown.Trigger>
          ) : (
            <Badge.Root tone={streaming ? 'info' : 'neutral'}>
              {streaming ? 'Streaming' : `Revision ${revision}`}
            </Badge.Root>
          )}
          <Button.Root type="submit" aria-disabled={streaming || !draft.trim() || undefined}>
            {streaming ? 'Generating…' : 'Send'}
          </Button.Root>
        </Stack.Root>
      </form>
    </div>
  );

  const artifactPane = (
    <div className={`${styles.pane} ${styles.artifactPane}`}>
      {!isCompact && paneSize === 0 && (
        <Stack.Root direction="row" justify="start">
          <Button.Root variant="secondary" onClick={restoreChatPane}>
            Show chat
          </Button.Root>
        </Stack.Root>
      )}
      <Tabs.Root value={activeTab} onValueChange={(next) => setActiveTab(next as ArtifactTab)}>
        <Tabs.List aria-label="Artifact views">
          <Tabs.Tab value="preview">Preview</Tabs.Tab>
          <Tabs.Tab value="code">Code</Tabs.Tab>
          <Tabs.Tab value="checks">Checks</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="preview">
          <Card.Root>
            <Card.Body>
              <Stack.Root gap="condensed">
                <Stack.Root direction="row" justify="between" align="center" wrap>
                  <Text.Root weight="medium">{`ReleaseStatusCard · rev ${revision}`}</Text.Root>
                  <Badge.Root tone={streaming ? 'info' : 'success'}>
                    {streaming ? 'Updating' : 'Ready'}
                  </Badge.Root>
                </Stack.Root>
                <Text.Root tone="muted">
                  {`Last synced with ${messages.length} conversation turns.`}
                </Text.Root>
              </Stack.Root>
            </Card.Body>
          </Card.Root>
        </Tabs.Panel>
        <Tabs.Panel value="code">
          <CodeBlock.Root tabIndex={0} role="region" aria-label="Generated component code" className={styles.code}>
            <code>{INITIAL_CODE}</code>
          </CodeBlock.Root>
        </Tabs.Panel>
        <Tabs.Panel value="checks">
          <Stack.Root gap="condensed">
            {INITIAL_CHECKS.map((check) => (
              <Stack.Root key={check.name} direction="row" justify="between" align="center" wrap>
                <Text.Root>{check.name}</Text.Root>
                <Badge.Root tone={check.tone}>{check.status}</Badge.Root>
              </Stack.Root>
            ))}
          </Stack.Root>
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  );

  return (
    <div ref={containerRef} className={styles.workspace}>
      <Stack.Root gap="condensed">
        <Stack.Root direction="row" gap="condensed" align="center" justify="between" wrap>
          <ToggleGroup.Root
            aria-label="Workspace layout"
            required
            value={layoutMode}
            onValueChange={(next) => {
              if (next) setLayoutMode(next as LayoutMode);
            }}
          >
            <ToggleGroup.Item value="auto">Auto</ToggleGroup.Item>
            <ToggleGroup.Item value="split">Split pane</ToggleGroup.Item>
            <ToggleGroup.Item value="compact">Compact (Drilldown)</ToggleGroup.Item>
          </ToggleGroup.Root>
          <Text.Root variant="label" tone="muted">
            {isCompact ? (
              <>
                <Code.Root>Drilldown</Code.Root>
                {' mobile stack'}
              </>
            ) : (
              <>
                <Code.Root>Splitter</Code.Root>
                {' desktop panes'}
              </>
            )}
          </Text.Root>
        </Stack.Root>

        {isCompact ? (
          <Drilldown.Root value={drillStack} onValueChange={(next) => setDrillStack(next)}>
            <div className={styles.compactFrame}>
              <div className={styles.compactHeader}>
                <Stack.Root direction="row" gap="condensed" align="center">
                  <Drilldown.Back />
                  <Text.Root weight="medium">
                    <Drilldown.Label />
                  </Text.Root>
                </Stack.Root>
                <Badge.Root tone={streaming ? 'info' : 'neutral'}>
                  {streaming ? 'Streaming' : `Rev ${revision}`}
                </Badge.Root>
              </div>
              <div className={styles.compactBody}>
                <Drilldown.Viewport className={styles.compactViewport}>
                  <Drilldown.View value="chat" label="Chat" className={styles.compactView}>
                    {chatPane}
                  </Drilldown.View>
                  <Drilldown.View value="artifact" label="Artifact" className={styles.compactView}>
                    {artifactPane}
                  </Drilldown.View>
                </Drilldown.Viewport>
              </div>
            </div>
          </Drilldown.Root>
        ) : (
          <Splitter.Root
            value={paneSize}
            onValueChange={handlePaneSizeChange}
            min={MIN_PANE_SIZE}
            max={MAX_PANE_SIZE}
            collapsible
            className={styles.frame}
          >
            <Splitter.Panel>{chatPane}</Splitter.Panel>
            <Splitter.Handle aria-label="Resize chat and artifact panes" />
            <Splitter.Panel>{artifactPane}</Splitter.Panel>
          </Splitter.Root>
        )}
      </Stack.Root>
    </div>
  );
}
