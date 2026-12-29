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
import { useEffect, useId, useMemo, useRef, useState } from 'react';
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

type UndoRecord = {
  label: string;
  restore: () => void;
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

const REFERENCE_NOW = Temporal.ZonedDateTime.from('2026-10-22T15:00:00-07:00[America/Los_Angeles]');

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

export default function NotificationCenterExample({ locale = 'en-US' }: { locale?: string }) {
  const titleId = useId();
  const [toaster] = useState(() => createToaster<InboxToast>());
  const announce = useAnnouncer();

  const [open, setOpen] = useState(false);
  const [stack, setStack] = useState<readonly string[]>(['inbox']);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [items, setItems] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastUndo, setLastUndo] = useState<UndoRecord | null>(null);
  const [prefs, setPrefs] = useState<Preferences>({
    mentions: true,
    replies: true,
    deploys: false,
  });

  const refreshTimerRef = useRef<number | null>(null);
  const refreshButtonRef = useRef<HTMLButtonElement>(null);
  const feedHandoffRef = useFocusHandoff({ to: refreshButtonRef });

  const popover = usePopover({
    open,
    onOpenChange: (next) => {
      setOpen(next);
      if (next) setStack(['inbox']);
    },
  });

  const roving = useRovingFocus({
    orientation: 'vertical',
    loop: false,
    typeahead: true,
  });

  useHotkey('Shift+N', () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) setStack(['inbox']);
      return next;
    });
  });

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const unreadCount = useMemo(() => items.filter((item) => item.unread).length, [items]);
  const visibleItems = useMemo(() => {
    if (filter === 'unread') return items.filter((item) => item.unread);
    if (filter === 'mentions') return items.filter((item) => item.mention);
    return items;
  }, [items, filter]);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  const toggleRead = (id: string, unread: boolean) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, unread } : item)));
    announce(unread ? 'Marked notification unread.' : 'Marked notification read.');
  };

  const openNotification = (id: string) => {
    setSelectedId(id);
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, unread: false } : item)));
  };

  const markAllRead = () => {
    if (unreadCount === 0) return;
    const snapshot = items;
    const undo = () => {
      setItems(snapshot);
      setLastUndo(null);
      announce('Restored unread notifications.');
    };
    setItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    setLastUndo({ label: `Marked ${unreadCount} read`, restore: undo });
    announce(`Marked ${unreadCount} notifications read.`);
    toaster.add({
      tone: 'success',
      title: `Marked ${unreadCount} notifications read`,
      duration: Infinity,
      undoLabel: 'Undo',
      onUndo: undo,
    });
  };

  const removeItem = (id: string, verb: 'Archived' | 'Snoozed') => {
    const target = items.find((item) => item.id === id);
    if (!target) return;
    const snapshot = items;
    const undo = () => {
      setItems(snapshot);
      setLastUndo(null);
      announce(`Restored "${target.title}".`);
    };
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
      setStack(['inbox']);
    }
    setLastUndo({ label: `${verb} "${target.title}"`, restore: undo });
    announce(`${verb} "${target.title}".`);
    toaster.add({
      tone: 'info',
      title: verb === 'Snoozed' ? 'Snoozed for 1 hour' : 'Notification archived',
      description: target.title,
      duration: Infinity,
      undoLabel: 'Undo',
      onUndo: undo,
    });
  };

  const triggerRefresh = () => {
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
    announce('Restored sample notifications.');
  };

  const isRootView = stack.length === 1;

  return (
    <Stack.Root gap="condensed">
      <div className={styles.bar}>
        <Stack.Root direction="row" align="center" wrap gap="condensed">
          <Text.Root weight="bold">Workspace header</Text.Root>
          <Text.Root tone="muted">
            Press <Kbd.Root>Shift</Kbd.Root>+<Kbd.Root>N</Kbd.Root> to toggle inbox
          </Text.Root>
        </Stack.Root>

        <Button.Root
          variant="secondary"
          tooltip={false}
          {...popover.getTriggerProps()}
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
        role="dialog"
        aria-labelledby={titleId}
        className={styles.popover}
      >
        <Drilldown.Root value={stack} onValueChange={(next) => setStack(next)}>
          <div className={styles.header}>
            <div className={styles.headerTitle}>
              <Drilldown.Back />
              <Text.Root as="h3" id={titleId} weight="bold">
                <Drilldown.Label />
              </Text.Root>
            </div>

            {isRootView ? (
              <Stack.Root direction="row" align="center" gap="condensed">
                <Button.Root
                  ref={refreshButtonRef}
                  type="button"
                  variant="ghost"
                  aria-label="Refresh notifications"
                  disabled={loading}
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
                  disabled={unreadCount === 0 || loading}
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
            ) : null}
          </div>

          <Drilldown.Viewport>
            <Drilldown.View value="inbox" label="Notifications">
              {lastUndo ? (
                <div className={styles.undoStrip} role="status">
                  <Text.Root lines={1}>{lastUndo.label}</Text.Root>
                  <Button.Root type="button" variant="ghost" onClick={lastUndo.restore}>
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
                <div className={styles.tabsWrap}>
                  <Tabs.List aria-label="Filter notifications">
                    <Tabs.Tab value="all">All ({items.length})</Tabs.Tab>
                    <Tabs.Tab value="unread">Unread ({unreadCount})</Tabs.Tab>
                    <Tabs.Tab value="mentions">Mentions</Tabs.Tab>
                  </Tabs.List>
                </div>

                {(['all', 'unread', 'mentions'] as const).map((tab) => (
                  <Tabs.Panel key={tab} value={tab}>
                    {tab === filter ? (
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
                          <EmptyState.Root>
                            <EmptyState.Title>All caught up</EmptyState.Title>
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
                        ) : (
                          <ul
                            {...roving.getContainerProps({
                              ref: feedHandoffRef,
                              className: styles.feedList,
                            })}
                          >
                            {visibleItems.map((item) => {
                              const at = REFERENCE_NOW.subtract({ minutes: item.minutesAgo });
                              const relative = formatRelativeTime(at, REFERENCE_NOW, { locale });
                              return (
                                <li key={item.id} className={styles.row} data-unread={item.unread ? 'true' : undefined}>
                                  <Drilldown.Trigger
                                    value="detail"
                                    variant="ghost"
                                    className={styles.rowTrigger}
                                    {...roving.getItemProps(item.id, { textValue: item.title })}
                                    onClick={() => openNotification(item.id)}
                                  >
                                    <Avatar.Root tone={categoryTone(item.author)}>
                                      <Avatar.Fallback>{item.initials}</Avatar.Fallback>
                                    </Avatar.Root>
                                    <Stack.Root as="span" gap="none" className={styles.rowBody}>
                                      <Text.Root as="span" weight={item.unread ? 'bold' : 'regular'}>
                                        {item.title}
                                      </Text.Root>
                                      <Text.Root as="span" tone="muted" lines={1}>
                                        {item.author} · {relative}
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
                                      <Menu.Item onSelect={() => removeItem(item.id, 'Snoozed')}>
                                        <Menu.ItemIcon>
                                          <Clock />
                                        </Menu.ItemIcon>
                                        Snooze 1 hour
                                      </Menu.Item>
                                      <Menu.Item onSelect={() => removeItem(item.id, 'Archived')}>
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
                          </ul>
                        )}
                      </div>
                    </ScrollArea.Root>
                    ) : null}
                  </Tabs.Panel>
                ))}
              </Tabs.Root>
            </Drilldown.View>

            <Drilldown.View value="detail" label={selectedItem ? selectedItem.channel : 'Thread'}>
              {selectedItem ? (
                <Stack.Root gap="normal" className={styles.detailBody}>
                  <Stack.Root direction="row" align="center" gap="condensed">
                    <Avatar.Root tone={categoryTone(selectedItem.author)}>
                      <Avatar.Fallback>{selectedItem.initials}</Avatar.Fallback>
                    </Avatar.Root>
                    <Stack.Root gap="none">
                      <Text.Root weight="bold">{selectedItem.author}</Text.Root>
                      <Text.Root tone="muted">
                        <time
                          dateTime={REFERENCE_NOW.subtract({ minutes: selectedItem.minutesAgo }).toInstant().toString()}
                        >
                          {formatRelativeTime(
                            REFERENCE_NOW.subtract({ minutes: selectedItem.minutesAgo }),
                            REFERENCE_NOW,
                            { locale },
                          )}
                        </time>
                      </Text.Root>
                    </Stack.Root>
                  </Stack.Root>

                  <Stack.Root gap="condensed">
                    <Text.Root weight="bold">{selectedItem.title}</Text.Root>
                    <Text.Root>{selectedItem.body}</Text.Root>
                  </Stack.Root>

                  <Separator.Root />

                  <Stack.Root direction="row" align="center" wrap gap="condensed">
                    <Button.Root
                      type="button"
                      variant="secondary"
                      onClick={() => toggleRead(selectedItem.id, !selectedItem.unread)}
                    >
                      {selectedItem.unread ? 'Mark read' : 'Mark unread'}
                    </Button.Root>
                    <Button.Root
                      type="button"
                      variant="secondary"
                      onClick={() => removeItem(selectedItem.id, 'Snoozed')}
                    >
                      <Button.Icon>
                        <Clock />
                      </Button.Icon>
                      Snooze 1h
                    </Button.Root>
                    <Button.Root
                      type="button"
                      variant="ghost"
                      onClick={() => removeItem(selectedItem.id, 'Archived')}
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
