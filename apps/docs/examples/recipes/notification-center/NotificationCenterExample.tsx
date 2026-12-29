'use client';

import {
  Avatar,
  Badge,
  Button,
  Drilldown,
  EmptyState,
  Kbd,
  Menu,
  Popover,
  ScrollArea,
  Separator,
  Skeleton,
  Stack,
  Switch,
  Tabs,
  Text,
  Toast,
  VisuallyHidden,
  categoryTone,
  createToaster,
  formatRelativeTime,
  useAnnouncer,
  useFocusHandoff,
  useHotkey,
  usePopover,
  useRovingFocus,
} from '@tounsoo/todae';
import {
  Archive,
  Bell,
  CheckCheck,
  Clock,
  Ellipsis,
  RefreshCw,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import styles from './NotificationCenter.module.css';

type NotificationFilter = 'all' | 'unread' | 'mentions';

type NotificationItem = {
  id: string;
  author: string;
  initials: string;
  title: string;
  body: string;
  channel: string;
  mention: boolean;
  unread: boolean;
  minutesAgo: number;
};

type UndoAction =
  | {
      kind: 'mark-all-read';
      label: string;
      ids: readonly string[];
    }
  | {
      kind: 'remove';
      label: string;
      item: NotificationItem;
      index: number;
    };

type InboxToast = {
  onUndo?: () => void;
  undoLabel?: string;
};

type Preferences = {
  mentions: boolean;
  replies: boolean;
  deploys: boolean;
};

const UNDO_TOAST_ID = 'notification-center-undo';
const REFRESH_FOCUS_TARGET = '__refresh__';

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    author: 'Mina Park',
    initials: 'MP',
    title: 'Mentioned you in #design-tokens',
    body: 'Can we check the APCA contrast on selected rows before cutting 0.14?',
    channel: '#design-tokens',
    mention: true,
    unread: true,
    minutesAgo: 4,
  },
  {
    id: 'n-2',
    author: 'Devon Brooks',
    initials: 'DB',
    title: 'Approved pull request #602',
    body: 'Looks clean across Chromium, Firefox, and WebKit. Ready whenever you want to merge.',
    channel: 'todae / PR #602',
    mention: false,
    unread: true,
    minutesAgo: 38,
  },
  {
    id: 'n-3',
    author: 'Sora Takahashi',
    initials: 'ST',
    title: 'Mentioned you in Release checklist',
    body: 'Added the Korean translation stamp step to the weekly verification guide.',
    channel: 'Docs / i18n',
    mention: true,
    unread: false,
    minutesAgo: 195,
  },
  {
    id: 'n-4',
    author: 'Elena Gomez',
    initials: 'EG',
    title: 'Production docs deploy succeeded',
    body: 'docs-stable fast-forwarded to the latest npm release with zero broken links.',
    channel: 'Deployments',
    mention: false,
    unread: false,
    minutesAgo: 1560,
  },
];

function formatItemTime(minutesAgo: number, referenceNow: Temporal.ZonedDateTime, locale: string) {
  const at = referenceNow.subtract({ minutes: minutesAgo });
  return {
    iso: at.toInstant().toString(),
    label: formatRelativeTime(at, referenceNow, { locale }),
  };
}

export default function NotificationCenterExample({ locale = 'en-US' }: { locale?: string }) {
  const titleId = useId();
  const [toaster] = useState(() => createToaster<InboxToast>());
  const announce = useAnnouncer();
  const referenceNow = useMemo(
    () => Temporal.ZonedDateTime.from('2026-10-22T15:00:00-07:00[America/Los_Angeles]'),
    [],
  );

  const [open, setOpen] = useState(false);
  const [drilldownKey, setDrilldownKey] = useState(0);
  const [stack, setStack] = useState<readonly string[]>(['inbox']);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [items, setItems] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailSnapshot, setDetailSnapshot] = useState<NotificationItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastUndo, setLastUndo] = useState<UndoAction | null>(null);
  const [pendingFocusTarget, setPendingFocusTarget] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Preferences>({
    mentions: true,
    replies: true,
    deploys: false,
  });

  const refreshTimerRef = useRef<number | null>(null);
  const bellButtonRef = useRef<HTMLButtonElement>(null);
  const refreshButtonRef = useRef<HTMLButtonElement>(null);
  const rowButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const feedHandoffRef = useFocusHandoff({ to: refreshButtonRef });
  const undoStripHandoffRef = useFocusHandoff({ to: refreshButtonRef });
  const emptyStateHandoffRef = useFocusHandoff({ to: refreshButtonRef });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
        setLoading(false);
      }
      if (stack.length > 1) {
        setStack(['inbox']);
        setSelectedId(null);
        setDetailSnapshot(null);
        setDrilldownKey((current) => current + 1);
      }
    }
  };

  const popover = usePopover({
    open,
    onOpenChange: handleOpenChange,
    restoreFocusRef: bellButtonRef,
  });

  const roving = useRovingFocus({
    orientation: 'vertical',
    loop: false,
    typeahead: true,
  });

  useHotkey('Alt+Shift+N', () => {
    handleOpenChange(!open);
  });

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!pendingFocusTarget) return;
    const target =
      pendingFocusTarget === REFRESH_FOCUS_TARGET
        ? refreshButtonRef.current
        : (rowButtonRefs.current.get(pendingFocusTarget) ?? refreshButtonRef.current);
    target?.focus();
    setPendingFocusTarget(null);
  }, [pendingFocusTarget]);

  const unreadCount = useMemo(() => items.filter((item) => item.unread).length, [items]);
  const visibleItems = useMemo(() => {
    if (filter === 'unread') return items.filter((item) => item.unread);
    if (filter === 'mentions') return items.filter((item) => item.mention);
    return items;
  }, [items, filter]);

  const detailItem = useMemo(() => {
    if (selectedId) {
      return items.find((item) => item.id === selectedId) ?? detailSnapshot;
    }
    return detailSnapshot;
  }, [items, selectedId, detailSnapshot]);

  const applyUndo = (action: UndoAction) => {
    if (action.kind === 'mark-all-read') {
      const idSet = new Set(action.ids);
      setItems((prev) => prev.map((item) => (idSet.has(item.id) ? { ...item, unread: true } : item)));
      announce('Restored unread notifications.');
    } else {
      setItems((prev) => {
        if (prev.some((existing) => existing.id === action.item.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(action.index, next.length), 0, action.item);
        return next;
      });
      announce(`Restored "${action.item.title}".`);
    }
    setLastUndo(null);
    toaster.dismiss(UNDO_TOAST_ID);
  };

  const pushUndo = (action: UndoAction, tone: 'success' | 'info', title: string, description?: string) => {
    setLastUndo(action);
    toaster.add({
      id: UNDO_TOAST_ID,
      tone,
      title,
      description,
      duration: Infinity,
      undoLabel: 'Undo',
      onUndo: () => applyUndo(action),
    });
  };

  const toggleRead = (id: string, unread: boolean) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, unread } : item)));
    setDetailSnapshot((prev) => (prev && prev.id === id ? { ...prev, unread } : prev));
    announce(unread ? 'Marked notification unread.' : 'Marked notification read.');
  };

  const openNotification = (item: NotificationItem) => {
    const opened = { ...item, unread: false };
    setSelectedId(item.id);
    setDetailSnapshot(opened);
    setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, unread: false } : entry)));
  };

  const markAllRead = () => {
    if (unreadCount === 0 || loading) return;
    const unreadIds = items.filter((item) => item.unread).map((item) => item.id);
    setItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    pushUndo(
      { kind: 'mark-all-read', label: `Marked ${unreadIds.length} read`, ids: unreadIds },
      'success',
      `Marked ${unreadIds.length} notifications read`,
    );
  };

  const removeItem = (id: string, verb: 'Archived' | 'Snoozed', fromRowMenu: boolean) => {
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return;
    const target = items[index]!;

    if (fromRowMenu) {
      const visibleIndex = visibleItems.findIndex((item) => item.id === id);
      const remaining = visibleItems.filter((item) => item.id !== id);
      if (remaining.length > 0 && visibleIndex !== -1) {
        const nextRow = remaining[Math.min(visibleIndex, remaining.length - 1)]!;
        setPendingFocusTarget(nextRow.id);
      } else {
        setPendingFocusTarget(REFRESH_FOCUS_TARGET);
      }
    }

    setItems((prev) => prev.filter((item) => item.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
      setStack(['inbox']);
    }

    pushUndo(
      { kind: 'remove', label: `${verb} "${target.title}"`, item: target, index },
      'info',
      verb === 'Snoozed' ? 'Snoozed for 1 hour' : 'Notification archived',
      target.title,
    );
  };

  const triggerRefresh = () => {
    if (loading) return;
    if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    setLoading(true);
    announce('Refreshing notifications.');
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      setLoading(false);
      announce('Notifications up to date.');
    }, 260);
  };

  const restoreSampleInbox = () => {
    setItems(INITIAL_NOTIFICATIONS);
    setFilter('all');
    setLastUndo(null);
    toaster.dismiss(UNDO_TOAST_ID);
    announce('Restored sample notifications.');
  };

  return (
    <Stack.Root gap="condensed">
      <div className={styles.bar}>
        <Stack.Root direction="row" align="center" wrap gap="condensed">
          <Text.Root weight="bold">Workspace header</Text.Root>
          <Text.Root tone="muted">
            Press <Kbd.Root>Alt</Kbd.Root>+<Kbd.Root>Shift</Kbd.Root>+<Kbd.Root>N</Kbd.Root> to toggle inbox
          </Text.Root>
        </Stack.Root>

        <Button.Root
          variant="secondary"
          aria-keyshortcuts="Alt+Shift+N"
          {...popover.getTriggerProps({ ref: bellButtonRef })}
        >
          <Button.Icon>
            <Bell />
          </Button.Icon>
          Notifications
          {unreadCount > 0 ? (
            <Badge.Root tone="info">
              {unreadCount}
              <VisuallyHidden.Root> unread</VisuallyHidden.Root>
            </Badge.Root>
          ) : null}
        </Button.Root>
      </div>

      <Popover.Root
        {...popover.getPopoverProps()}
        arrows={false}
        role="dialog"
        aria-labelledby={titleId}
        className={styles.popover}
      >
        <Drilldown.Root key={drilldownKey} value={stack} onValueChange={(next) => setStack(next)}>
          <div className={styles.header}>
            <div className={styles.headerTitle}>
              <Drilldown.Back />
              <Text.Root as="h2" id={titleId} weight="bold">
                <Drilldown.Label />
              </Text.Root>
            </div>
          </div>

          <Drilldown.Viewport>
            <Drilldown.View value="inbox" label="Notifications">
              {lastUndo ? (
                <div ref={undoStripHandoffRef} className={styles.undoStrip}>
                  <Text.Root lines={1}>{lastUndo.label}</Text.Root>
                  <Button.Root type="button" variant="ghost" onClick={() => applyUndo(lastUndo)}>
                    <Button.Icon>
                      <RotateCcw />
                    </Button.Icon>
                    Undo
                  </Button.Root>
                </div>
              ) : null}

              <Tabs.Root
                value={filter}
                onValueChange={(next) => {
                  if (next === 'all' || next === 'unread' || next === 'mentions') setFilter(next);
                }}
              >
                <div className={styles.inboxBar}>
                  <Tabs.List aria-label="Filter notifications">
                    <Tabs.Tab value="all">All ({items.length})</Tabs.Tab>
                    <Tabs.Tab value="unread">Unread ({unreadCount})</Tabs.Tab>
                    <Tabs.Tab value="mentions">Mentions</Tabs.Tab>
                  </Tabs.List>

                  <Stack.Root direction="row" align="center" gap="condensed">
                    <Button.Root
                      ref={refreshButtonRef}
                      type="button"
                      variant="ghost"
                      aria-label="Refresh notifications"
                      aria-disabled={loading || undefined}
                      onClick={triggerRefresh}
                    >
                      <Button.Icon>
                        <RefreshCw />
                      </Button.Icon>
                    </Button.Root>
                    <Button.Root
                      type="button"
                      variant="ghost"
                      aria-label="Mark all read"
                      aria-disabled={unreadCount === 0 || loading || undefined}
                      onClick={markAllRead}
                    >
                      <Button.Icon>
                        <CheckCheck />
                      </Button.Icon>
                    </Button.Root>
                    <Drilldown.Trigger value="preferences" variant="ghost" aria-label="Notification preferences">
                      <Button.Icon>
                        <Settings />
                      </Button.Icon>
                    </Drilldown.Trigger>
                  </Stack.Root>
                </div>

                {(['all', 'unread', 'mentions'] as const).map((tab) => (
                  <Tabs.Panel key={tab} value={tab}>
                    <ScrollArea.Root aria-label="Notification feed" className={styles.feedScroll}>
                      <div aria-busy={loading}>
                        {loading ? (
                          <div className={styles.feedList}>
                            <VisuallyHidden.Root>Loading notifications…</VisuallyHidden.Root>
                            {[0, 1, 2].map((slot) => (
                              <div key={slot} className={styles.skeletonRow} aria-hidden="true">
                                <Skeleton.Root variant="shimmer" className={styles.skeletonAvatar} />
                                <Stack.Root gap="condensed" className={styles.skeletonLines}>
                                  <Skeleton.Root variant="shimmer" />
                                  <Skeleton.Root variant="shimmer" className={styles.skeletonShort} />
                                </Stack.Root>
                              </div>
                            ))}
                          </div>
                        ) : visibleItems.length === 0 ? (
                          <div ref={emptyStateHandoffRef}>
                            <EmptyState.Root>
                              <EmptyState.Title as="h3">All caught up</EmptyState.Title>
                              <EmptyState.Description>
                                {items.length === 0
                                  ? 'Every notification has been cleared from this inbox.'
                                  : 'No notifications match this filter.'}
                              </EmptyState.Description>
                              <EmptyState.Actions>
                                {items.length === 0 ? (
                                  <Button.Root type="button" variant="secondary" onClick={restoreSampleInbox}>
                                    Restore sample inbox
                                  </Button.Root>
                                ) : (
                                  <Button.Root type="button" variant="secondary" onClick={() => setFilter('all')}>
                                    Show all
                                  </Button.Root>
                                )}
                              </EmptyState.Actions>
                            </EmptyState.Root>
                          </div>
                        ) : (
                          <Stack.Root
                            as="ul"
                            gap="condensed"
                            {...roving.getContainerProps({
                              ref: feedHandoffRef,
                              className: styles.feedList,
                            })}
                          >
                            {visibleItems.map((item) => {
                              const time = formatItemTime(item.minutesAgo, referenceNow, locale);
                              return (
                                <li
                                  key={item.id}
                                  className={styles.row}
                                  data-unread={item.unread ? 'true' : undefined}
                                >
                                  <Drilldown.Trigger
                                    value="detail"
                                    variant="ghost"
                                    className={styles.rowTrigger}
                                    {...roving.getItemProps(item.id, { textValue: item.title })}
                                    ref={(node) => {
                                      if (node) rowButtonRefs.current.set(item.id, node);
                                      else rowButtonRefs.current.delete(item.id);
                                    }}
                                    onClick={() => openNotification(item)}
                                  >
                                    <Avatar.Root tone={categoryTone(item.author)}>
                                      <Avatar.Fallback>{item.initials}</Avatar.Fallback>
                                    </Avatar.Root>
                                    <Stack.Root as="span" gap="none" className={styles.rowBody}>
                                      <Text.Root as="span" weight={item.unread ? 'bold' : 'regular'}>
                                        {item.title}
                                        {item.unread ? <VisuallyHidden.Root> unread</VisuallyHidden.Root> : null}
                                      </Text.Root>
                                      <Text.Root as="span" tone="muted" lines={1}>
                                        {item.author} · <time dateTime={time.iso}>{time.label}</time>
                                      </Text.Root>
                                    </Stack.Root>
                                    {item.unread ? <span className={styles.unreadDot} aria-hidden="true" /> : null}
                                  </Drilldown.Trigger>

                                  <Menu.Root>
                                    <Menu.Trigger variant="ghost" aria-label={`Actions for ${item.title}`}>
                                      <Button.Icon>
                                        <Ellipsis />
                                      </Button.Icon>
                                    </Menu.Trigger>
                                    <Menu.Content>
                                      <Menu.Item onSelect={() => toggleRead(item.id, !item.unread)}>
                                        {item.unread ? 'Mark as read' : 'Mark as unread'}
                                      </Menu.Item>
                                      <Menu.Item onSelect={() => removeItem(item.id, 'Snoozed', true)}>
                                        <Menu.ItemIcon>
                                          <Clock />
                                        </Menu.ItemIcon>
                                        Snooze 1 hour
                                      </Menu.Item>
                                      <Menu.Item onSelect={() => removeItem(item.id, 'Archived', true)}>
                                        <Menu.ItemIcon>
                                          <Archive />
                                        </Menu.ItemIcon>
                                        Archive
                                      </Menu.Item>
                                    </Menu.Content>
                                  </Menu.Root>
                                </li>
                              );
                            })}
                          </Stack.Root>
                        )}
                      </div>
                    </ScrollArea.Root>
                  </Tabs.Panel>
                ))}
              </Tabs.Root>
            </Drilldown.View>

            <Drilldown.View value="detail" label={detailItem ? detailItem.channel : 'Thread'}>
              {detailItem ? (
                <Stack.Root gap="normal" className={styles.detailBody}>
                  <Stack.Root direction="row" align="center" gap="condensed">
                    <Avatar.Root tone={categoryTone(detailItem.author)}>
                      <Avatar.Fallback>{detailItem.initials}</Avatar.Fallback>
                    </Avatar.Root>
                    <Stack.Root gap="none">
                      <Text.Root weight="bold">{detailItem.author}</Text.Root>
                      <Text.Root tone="muted">
                        {(() => {
                          const time = formatItemTime(detailItem.minutesAgo, referenceNow, locale);
                          return <time dateTime={time.iso}>{time.label}</time>;
                        })()}
                      </Text.Root>
                    </Stack.Root>
                  </Stack.Root>

                  <Stack.Root gap="condensed">
                    <Text.Root weight="bold">{detailItem.title}</Text.Root>
                    <Text.Root>{detailItem.body}</Text.Root>
                  </Stack.Root>

                  <Separator.Root />

                  <Stack.Root direction="row" align="center" wrap gap="condensed">
                    <Button.Root
                      type="button"
                      variant="secondary"
                      onClick={() => toggleRead(detailItem.id, !detailItem.unread)}
                    >
                      {detailItem.unread ? 'Mark read' : 'Mark unread'}
                    </Button.Root>
                    <Button.Root
                      type="button"
                      variant="secondary"
                      onClick={() => removeItem(detailItem.id, 'Snoozed', false)}
                    >
                      <Button.Icon>
                        <Clock />
                      </Button.Icon>
                      Snooze 1h
                    </Button.Root>
                    <Button.Root
                      type="button"
                      variant="ghost"
                      onClick={() => removeItem(detailItem.id, 'Archived', false)}
                    >
                      <Button.Icon>
                        <Archive />
                      </Button.Icon>
                      Archive
                    </Button.Root>
                  </Stack.Root>
                </Stack.Root>
              ) : null}
            </Drilldown.View>

            <Drilldown.View value="preferences" label="Notification preferences">
              <Stack.Root gap="normal" className={styles.prefsBody}>
                <Text.Root tone="muted">
                  Choose which workspace events trigger inbox badges and alerts.
                </Text.Root>
                <Switch.Root
                  checked={prefs.mentions}
                  onCheckedChange={(checked) => setPrefs((prev) => ({ ...prev, mentions: checked }))}
                >
                  Direct mentions
                </Switch.Root>
                <Switch.Root
                  checked={prefs.replies}
                  onCheckedChange={(checked) => setPrefs((prev) => ({ ...prev, replies: checked }))}
                >
                  Pull request reviews and replies
                </Switch.Root>
                <Switch.Root
                  checked={prefs.deploys}
                  onCheckedChange={(checked) => setPrefs((prev) => ({ ...prev, deploys: checked }))}
                >
                  Production deploy summaries
                </Switch.Root>
              </Stack.Root>
            </Drilldown.View>
          </Drilldown.Viewport>
        </Drilldown.Root>
      </Popover.Root>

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
    </Stack.Root>
  );
}
