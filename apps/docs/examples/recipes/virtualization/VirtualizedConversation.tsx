'use client';

import { Button, Conversation, Message, Stack, Text, useStreamingStatus, type StreamingPhase } from '@tounsoo/todae';
import { useEffect, useRef, useState, type UIEvent } from 'react';
import styles from './Virtualization.module.css';
import { computeWindow } from './windowing';

type ChatMessage = {
  id: string;
  from: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
};

const INITIAL_MESSAGES: readonly ChatMessage[] = Array.from({ length: 500 }, (_, i) => ({
  id: `msg-${i + 1}`,
  from: i % 2 === 0 ? 'user' : 'assistant',
  text:
    i % 2 === 0
      ? `Turn ${i + 1}: Check build status for release candidate.`
      : `Turn ${i + 1}: All workspace checks passed with zero regressions.`,
}));

const ITEM_HEIGHT = 76;
const VIEWPORT_HEIGHT = 288;

export default function VirtualizedConversation() {
  const viewportRef = useRef<HTMLElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [messages, setMessages] = useState<readonly ChatMessage[]>(INITIAL_MESSAGES);
  const [scrollTop, setScrollTop] = useState(() => Math.max(0, INITIAL_MESSAGES.length * ITEM_HEIGHT - VIEWPORT_HEIGHT));
  const [phase, setPhase] = useState<StreamingPhase>('idle');

  const streaming = phase === 'streaming';

  const streamingStatus = useStreamingStatus({
    status: phase,
    milestone: streaming ? 'Streaming live deployment summary' : undefined,
    completeMessage: 'Reply complete',
  });

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const range = computeWindow({
    totalCount: messages.length,
    itemHeight: ITEM_HEIGHT,
    scrollTop,
    viewportHeight: VIEWPORT_HEIGHT,
  });

  const visible = messages.slice(range.start, range.end);

  const handleScroll = (event: UIEvent<HTMLElement>) => {
    setScrollTop(event.currentTarget.scrollTop);
  };

  const appendStreamingReply = () => {
    if (streaming) return;
    const nextNumber = messages.length + 1;
    const id = `msg-${nextNumber}`;
    setPhase('streaming');
    setMessages((prev) => [
      ...prev,
      { id, from: 'assistant', text: `Turn ${nextNumber}: Streaming live deployment summary…`, streaming: true },
    ]);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setMessages((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, text: `Turn ${nextNumber}: Deployment verified across all regions.`, streaming: false }
            : item,
        ),
      );
      setPhase('complete');
    }, 900);
  };

  return (
    <Stack.Root gap="condensed">
      <Stack.Root direction="row" gap="condensed" align="center" justify="between" wrap>
        <Text.Root variant="label" tone="muted">
          {`${visible.length} of ${messages.length} messages mounted`}
        </Text.Root>
        <Button.Root
          variant="secondary"
          aria-disabled={streaming || undefined}
          onClick={appendStreamingReply}
        >
          {streaming ? 'Streaming…' : 'Stream reply'}
        </Button.Root>
      </Stack.Root>
      <Conversation.Root announceMessages={false} className={styles.conversationFrame}>
        <Conversation.Viewport
          ref={viewportRef}
          aria-label="Virtualized conversation"
          className={styles.conversationViewport}
          onScroll={handleScroll}
        >
          <Conversation.Content role="feed" {...streamingStatus.getRegionProps()}>
            {range.topOffset > 0 && <div aria-hidden="true" style={{ blockSize: range.topOffset }} />}
            {visible.map((item, offset) => {
              const index = range.start + offset;
              return (
                <Message.Root
                  key={item.id}
                  from={item.from}
                  streaming={item.streaming}
                  aria-setsize={messages.length}
                  aria-posinset={index + 1}
                  className={styles.conversationMessage}
                >
                  <Message.Content>{item.text}</Message.Content>
                </Message.Root>
              );
            })}
            {range.bottomOffset > 0 && <div aria-hidden="true" style={{ blockSize: range.bottomOffset }} />}
          </Conversation.Content>
        </Conversation.Viewport>
        <Conversation.ScrollButton />
      </Conversation.Root>
    </Stack.Root>
  );
}
