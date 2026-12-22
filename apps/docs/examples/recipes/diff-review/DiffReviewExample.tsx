'use client';

import {
  Badge,
  Button,
  Card,
  Code,
  CodeBlock,
  Kbd,
  Stack,
  Text,
  Toolbar,
  useAnnouncer,
  type BadgeTone,
} from '@tounsoo/todae';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import styles from './DiffReview.module.css';

type HunkDecision = 'pending' | 'accepted' | 'rejected';

type DiffLine = {
  kind: 'context' | 'added' | 'removed';
  text: string;
};

type DiffHunk = {
  id: string;
  filePath: string;
  range: string;
  lines: readonly DiffLine[];
};

type DiffFile = {
  path: string;
  hunks: readonly DiffHunk[];
};

const FILES: readonly DiffFile[] = [
  {
    path: 'src/tokens/contrast.ts',
    hunks: [
      {
        id: 'contrast-1',
        filePath: 'src/tokens/contrast.ts',
        range: '@@ -12,4 +12,5 @@',
        lines: [
          { kind: 'context', text: 'export const MIN_TEXT_LC = 60;' },
          { kind: 'removed', text: 'export const MIN_LARGE_LC = 45;' },
          { kind: 'added', text: 'export const MIN_LARGE_LC = 50;' },
          { kind: 'added', text: 'export const MIN_HIGH_CONTRAST_LC = 75;' },
          { kind: 'context', text: 'export function passesText(lc: number) {' },
        ],
      },
      {
        id: 'contrast-2',
        filePath: 'src/tokens/contrast.ts',
        range: '@@ -38,4 +39,4 @@',
        lines: [
          { kind: 'context', text: 'export function formatLc(lc: number) {' },
          { kind: 'removed', text: '  return `${Math.round(lc)} Lc`;' },
          { kind: 'added', text: '  return `Lc ${Math.round(Math.abs(lc))}`;' },
          { kind: 'context', text: '}' },
        ],
      },
    ],
  },
  {
    path: 'src/components/Button.tsx',
    hunks: [
      {
        id: 'button-1',
        filePath: 'src/components/Button.tsx',
        range: '@@ -54,3 +54,3 @@',
        lines: [
          { kind: 'context', text: 'export function isInert(props: ButtonRootProps) {' },
          { kind: 'removed', text: '  return Boolean(props.disabled);' },
          { kind: 'added', text: '  return Boolean(props.disabled || props["aria-disabled"] === true);' },
          { kind: 'context', text: '}' },
        ],
      },
    ],
  },
];

const ALL_HUNKS: readonly DiffHunk[] = FILES.flatMap((file) => file.hunks);

const DECISION_TONES: Record<HunkDecision, BadgeTone> = {
  pending: 'neutral',
  accepted: 'success',
  rejected: 'critical',
};

const DECISION_LABELS: Record<HunkDecision, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
};

function fileSummary(decisions: readonly HunkDecision[]): { tone: BadgeTone; label: string } {
  if (decisions.every((state) => state === 'accepted')) return { tone: 'success', label: 'Accepted' };
  if (decisions.every((state) => state === 'rejected')) return { tone: 'critical', label: 'Rejected' };
  if (decisions.every((state) => state === 'pending')) return { tone: 'neutral', label: 'Pending' };
  return { tone: 'info', label: 'Mixed' };
}

function initialDecisions(): Record<string, HunkDecision> {
  return Object.fromEntries(ALL_HUNKS.map((hunk) => [hunk.id, 'pending' as const]));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('input, textarea, select');
}

export default function DiffReviewExample() {
  const baseId = useId();
  const announce = useAnnouncer();
  const hunkTitleRefs = useRef(new Map<string, HTMLDivElement>());
  const [decisions, setDecisions] = useState<Record<string, HunkDecision>>(initialDecisions);
  const [activeIndex, setActiveIndex] = useState(0);

  const acceptedCount = ALL_HUNKS.filter((hunk) => decisions[hunk.id] === 'accepted').length;
  const rejectedCount = ALL_HUNKS.filter((hunk) => decisions[hunk.id] === 'rejected').length;
  const reviewedCount = acceptedCount + rejectedCount;
  const allAccepted = acceptedCount === ALL_HUNKS.length;
  const allRejected = rejectedCount === ALL_HUNKS.length;
  const allPending = reviewedCount === 0;

  const focusHunk = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= ALL_HUNKS.length) return;
    const hunk = ALL_HUNKS[nextIndex]!;
    setActiveIndex(nextIndex);
    const node = hunkTitleRefs.current.get(hunk.id);
    if (node) {
      node.focus();
      if (typeof node.scrollIntoView === 'function') {
        node.scrollIntoView({ block: 'nearest' });
      }
    }
    const status = DECISION_LABELS[decisions[hunk.id] ?? 'pending'].toLowerCase();
    announce(`Hunk ${nextIndex + 1} of ${ALL_HUNKS.length}, ${hunk.filePath}, ${status}`);
  };

  const decideHunk = (hunk: DiffHunk, next: HunkDecision) => {
    const index = ALL_HUNKS.findIndex((item) => item.id === hunk.id);
    if (index >= 0) setActiveIndex(index);
    setDecisions((prev) => ({ ...prev, [hunk.id]: next }));
    announce(`Hunk ${index + 1} in ${hunk.filePath} ${DECISION_LABELS[next].toLowerCase()}`);
  };

  const decideFile = (file: DiffFile, next: HunkDecision) => {
    setDecisions((prev) => {
      const updated = { ...prev };
      for (const hunk of file.hunks) updated[hunk.id] = next;
      return updated;
    });
    const countLabel = file.hunks.length === 1 ? '1 hunk' : `all ${file.hunks.length} hunks`;
    announce(`${file.path}: ${countLabel} ${DECISION_LABELS[next].toLowerCase()}`);
  };

  const decideAll = (next: HunkDecision) => {
    setDecisions(Object.fromEntries(ALL_HUNKS.map((hunk) => [hunk.id, next])));
    announce(`All ${ALL_HUNKS.length} hunks ${DECISION_LABELS[next].toLowerCase()}`);
  };

  const handleReviewKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (isEditableTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (key === 'j' && activeIndex < ALL_HUNKS.length - 1) {
      event.preventDefault();
      focusHunk(activeIndex + 1);
    } else if (key === 'k' && activeIndex > 0) {
      event.preventDefault();
      focusHunk(activeIndex - 1);
    }
  };

  return (
    <div
      role="region"
      aria-label="Patch review"
      className={styles.review}
      onKeyDown={handleReviewKeyDown}
    >
      <Stack.Root gap="normal">
        <Stack.Root direction="row" gap="condensed" align="center" justify="between" wrap>
          <Stack.Root direction="row" gap="condensed" align="center" wrap>
            <Badge.Root tone={reviewedCount === ALL_HUNKS.length ? 'success' : 'neutral'}>
              {`${reviewedCount} of ${ALL_HUNKS.length} reviewed`}
            </Badge.Root>
            <Text.Root variant="label" tone="muted">
              {`${acceptedCount} accepted · ${rejectedCount} rejected · Jump with `}
              <Kbd.Root>J</Kbd.Root>
              {' / '}
              <Kbd.Root>K</Kbd.Root>
            </Text.Root>
          </Stack.Root>
          <Toolbar.Root aria-label="Patch review actions">
            <Button.Root
              variant="secondary"
              aria-disabled={activeIndex === 0 || undefined}
              onClick={() => focusHunk(activeIndex - 1)}
            >
              Previous hunk
            </Button.Root>
            <Button.Root
              variant="secondary"
              aria-disabled={activeIndex === ALL_HUNKS.length - 1 || undefined}
              onClick={() => focusHunk(activeIndex + 1)}
            >
              Next hunk
            </Button.Root>
            <Toolbar.Separator />
            <Button.Root
              variant="secondary"
              aria-disabled={allAccepted || undefined}
              onClick={() => decideAll('accepted')}
            >
              Accept all
            </Button.Root>
            <Button.Root
              variant="secondary"
              aria-disabled={allRejected || undefined}
              onClick={() => decideAll('rejected')}
            >
              Reject all
            </Button.Root>
            <Button.Root
              variant="ghost"
              aria-disabled={allPending || undefined}
              onClick={() => decideAll('pending')}
            >
              Reset all
            </Button.Root>
          </Toolbar.Root>
        </Stack.Root>

        {FILES.map((file) => {
          const fileDecisions = file.hunks.map((hunk) => decisions[hunk.id] ?? 'pending');
          const fileAllAccepted = fileDecisions.every((state) => state === 'accepted');
          const fileAllRejected = fileDecisions.every((state) => state === 'rejected');
          const fileAllPending = fileDecisions.every((state) => state === 'pending');
          const summary = fileSummary(fileDecisions);

          return (
            <Card.Root key={file.path}>
              <Card.Header>
                <Stack.Root direction="row" gap="condensed" align="center" justify="between" wrap>
                  <Stack.Root direction="row" gap="condensed" align="center" wrap>
                    <Code.Root>{file.path}</Code.Root>
                    <Badge.Root tone={summary.tone}>{summary.label}</Badge.Root>
                  </Stack.Root>
                  <Toolbar.Root aria-label={`Actions for ${file.path}`}>
                    <Button.Root
                      variant="secondary"
                      aria-disabled={fileAllAccepted || undefined}
                      onClick={() => decideFile(file, 'accepted')}
                    >
                      Accept file
                    </Button.Root>
                    <Button.Root
                      variant="secondary"
                      aria-disabled={fileAllRejected || undefined}
                      onClick={() => decideFile(file, 'rejected')}
                    >
                      Reject file
                    </Button.Root>
                    <Button.Root
                      variant="ghost"
                      aria-disabled={fileAllPending || undefined}
                      onClick={() => decideFile(file, 'pending')}
                    >
                      Reset file
                    </Button.Root>
                  </Toolbar.Root>
                </Stack.Root>
              </Card.Header>
              <Card.Body>
                <Stack.Root gap="condensed">
                  {file.hunks.map((hunk) => {
                    const hunkIndex = ALL_HUNKS.findIndex((item) => item.id === hunk.id);
                    const decision = decisions[hunk.id] ?? 'pending';
                    const headingId = `${baseId}-${hunk.id}`;
                    const isActive = hunkIndex === activeIndex;

                    return (
                      <section
                        key={hunk.id}
                        aria-labelledby={headingId}
                        data-active={isActive ? '' : undefined}
                        className={styles.hunk}
                        onFocusCapture={() => setActiveIndex(hunkIndex)}
                        onPointerDown={() => setActiveIndex(hunkIndex)}
                      >
                        <div className={styles.hunkHeader}>
                          <div
                            id={headingId}
                            ref={(el) => {
                              if (el) hunkTitleRefs.current.set(hunk.id, el);
                              else hunkTitleRefs.current.delete(hunk.id);
                            }}
                            tabIndex={-1}
                            className={styles.hunkTitle}
                          >
                            <Text.Root weight="medium">{`Hunk ${hunkIndex + 1} of ${ALL_HUNKS.length}`}</Text.Root>
                            {' '}
                            <Code.Root>{hunk.range}</Code.Root>
                            {' '}
                            <Badge.Root tone={DECISION_TONES[decision]}>{DECISION_LABELS[decision]}</Badge.Root>
                          </div>
                          <Toolbar.Root aria-label={`Hunk ${hunkIndex + 1} in ${file.path}`}>
                            <Button.Root
                              variant="secondary"
                              pressed={decision === 'accepted'}
                              onPressedChange={(pressed) => decideHunk(hunk, pressed ? 'accepted' : 'pending')}
                            >
                              Accept
                            </Button.Root>
                            <Button.Root
                              variant="secondary"
                              pressed={decision === 'rejected'}
                              onPressedChange={(pressed) => decideHunk(hunk, pressed ? 'rejected' : 'pending')}
                            >
                              Reject
                            </Button.Root>
                          </Toolbar.Root>
                        </div>
                        <CodeBlock.Root
                          tabIndex={0}
                          role="region"
                          aria-label={`Diff for ${file.path} hunk ${hunkIndex + 1}`}
                          className={styles.code}
                        >
                          <code>
                            {hunk.lines.map((line, lineIndex) => {
                              if (line.kind === 'added') {
                                return (
                                  <ins key={lineIndex} className={styles.lineAdded}>
                                    {`+ ${line.text}\n`}
                                  </ins>
                                );
                              }
                              if (line.kind === 'removed') {
                                return (
                                  <del key={lineIndex} className={styles.lineRemoved}>
                                    {`- ${line.text}\n`}
                                  </del>
                                );
                              }
                              return (
                                <span key={lineIndex} className={styles.line}>
                                  {`  ${line.text}\n`}
                                </span>
                              );
                            })}
                          </code>
                        </CodeBlock.Root>
                      </section>
                    );
                  })}
                </Stack.Root>
              </Card.Body>
            </Card.Root>
          );
        })}
      </Stack.Root>
    </div>
  );
}
