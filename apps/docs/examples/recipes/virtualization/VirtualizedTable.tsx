'use client';

import { Badge, EmptyState, Field, Label, ScrollArea, Stack, Table, Text, type BadgeTone } from '@tounsoo/todae';
import { useId, useMemo, useRef, useState, type UIEvent } from 'react';
import styles from './Virtualization.module.css';
import { computeWindow } from './windowing';

type EventStatus = 'Ready' | 'Pending' | 'Failed';
type EventRow = {
  id: string;
  service: string;
  status: EventStatus;
  durationMs: number;
};

const STATUSES: readonly EventStatus[] = ['Ready', 'Pending', 'Failed'];
const TONES: Record<EventStatus, BadgeTone> = { Ready: 'success', Pending: 'warning', Failed: 'critical' };
const SERVICES = ['api-gateway', 'auth-edge', 'billing-worker', 'docs-cdn', 'search-index'];

const ROWS: readonly EventRow[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `EVT-${String(i + 1).padStart(4, '0')}`,
  service: SERVICES[i % SERVICES.length]!,
  status: STATUSES[i % STATUSES.length]!,
  durationMs: 42 + ((i * 37) % 480),
}));

const ROW_HEIGHT = 44;
const VIEWPORT_HEIGHT = 288;

export default function VirtualizedTable() {
  const filterId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [scrollTop, setScrollTop] = useState(0);

  const needle = query.trim().toLowerCase();
  const matches = useMemo(
    () => (needle ? ROWS.filter((row) => `${row.id} ${row.service} ${row.status}`.toLowerCase().includes(needle)) : ROWS),
    [needle],
  );

  const range = computeWindow({
    totalCount: matches.length,
    itemHeight: ROW_HEIGHT,
    scrollTop,
    viewportHeight: VIEWPORT_HEIGHT,
  });

  const visible = matches.slice(range.start, range.end);

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    setScrollTop(event.currentTarget.scrollTop);
  };

  const handleFilterChange = (next: string) => {
    setQuery(next);
    setScrollTop(0);
    if (viewportRef.current) viewportRef.current.scrollTop = 0;
  };

  return (
    <Stack.Root gap="condensed" style={{ inlineSize: '100%' }}>
      <Stack.Root direction="row" gap="normal" align="end" justify="between" wrap>
        <Field.Group>
          <Label.Root htmlFor={filterId}>Filter events</Label.Root>
          <Field.Root id={filterId}>
            <Field.TextInput
              type="search"
              value={query}
              onChange={(event) => handleFilterChange(event.target.value)}
              placeholder="Search by ID, service, or status"
            />
          </Field.Root>
        </Field.Group>
        <Text.Root variant="label" tone="muted">
          {`${visible.length} of ${matches.length} rows mounted`}
        </Text.Root>
      </Stack.Root>
      <ScrollArea.Root
        ref={viewportRef}
        axis="both"
        focusable
        aria-label="Deployment events"
        className={styles.tableViewport}
        onScroll={handleScroll}
      >
        <Table.Root aria-rowcount={matches.length === 0 ? undefined : matches.length + 1}>
          <Table.Caption>Recent deployment events</Table.Caption>
          <Table.Head className={styles.stickyHead}>
            <Table.Row aria-rowindex={1}>
              <Table.HeaderCell scope="col">Event</Table.HeaderCell>
              <Table.HeaderCell scope="col">Service</Table.HeaderCell>
              <Table.HeaderCell scope="col">Status</Table.HeaderCell>
              <Table.HeaderCell scope="col">Duration</Table.HeaderCell>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            {matches.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={4}>
                  <EmptyState.Root>
                    <EmptyState.Title as="h3">No matching events</EmptyState.Title>
                    <EmptyState.Description>{`Nothing matches "${query}".`}</EmptyState.Description>
                  </EmptyState.Root>
                </Table.Cell>
              </Table.Row>
            ) : (
              <>
                {range.topOffset > 0 && (
                  <tr aria-hidden="true">
                    <td colSpan={4} className={styles.spacerCell} style={{ blockSize: range.topOffset }} />
                  </tr>
                )}
                {visible.map((row, offset) => {
                  const index = range.start + offset;
                  return (
                    <Table.Row key={row.id} aria-rowindex={index + 2} className={styles.tableRow}>
                      <Table.HeaderCell scope="row">{row.id}</Table.HeaderCell>
                      <Table.Cell>{row.service}</Table.Cell>
                      <Table.Cell>
                        <Badge.Root tone={TONES[row.status]}>{row.status}</Badge.Root>
                      </Table.Cell>
                      <Table.Cell>{`${row.durationMs} ms`}</Table.Cell>
                    </Table.Row>
                  );
                })}
                {range.bottomOffset > 0 && (
                  <tr aria-hidden="true">
                    <td colSpan={4} className={styles.spacerCell} style={{ blockSize: range.bottomOffset }} />
                  </tr>
                )}
              </>
            )}
          </Table.Body>
        </Table.Root>
      </ScrollArea.Root>
    </Stack.Root>
  );
}
