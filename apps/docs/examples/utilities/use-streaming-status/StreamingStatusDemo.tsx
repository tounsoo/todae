'use client';

import { Badge, Button, Card, Stack, Text, useStreamingStatus, type StreamingPhase } from '@tounsoo/todae';
import { useState } from 'react';

const STEPS = [
  { milestone: 'Searching documentation', text: 'Checking docs for streaming guidelines…' },
  { milestone: 'Running verification checks', text: 'Checking docs for streaming guidelines… Verified live region timing.' },
  {
    milestone: 'Drafting summary',
    text: 'Checking docs for streaming guidelines… Verified live region timing. Draft ready.',
  },
] as const;

export default function StreamingStatusDemo() {
  const [status, setStatus] = useState<StreamingPhase>('idle');
  const [stepIndex, setStepIndex] = useState(-1);
  const [errorText, setErrorText] = useState('');

  const activeStep = stepIndex >= 0 ? STEPS[stepIndex] : undefined;
  const streaming = status === 'streaming';

  const { getRegionProps } = useStreamingStatus({
    status,
    milestone: activeStep?.milestone,
    throttleMs: 3000,
    stoppedMessage: 'Response stopped',
    errorMessage: errorText,
  });

  function startStream() {
    if (streaming) return;
    setErrorText('');
    setStepIndex(0);
    setStatus('streaming');
  }

  function advanceStep() {
    if (!streaming) return;
    if (stepIndex + 1 < STEPS.length) {
      setStepIndex((i) => i + 1);
    } else {
      setStatus('complete');
    }
  }

  function stopStream() {
    if (!streaming) return;
    setStatus('stopped');
  }

  function triggerError() {
    if (!streaming) return;
    setErrorText('Stream interrupted');
    setStatus('error');
  }

  return (
    <Stack.Root gap="condensed">
      <Stack.Root direction="row" wrap gap="condensed">
        <Button.Root onClick={startStream} aria-disabled={streaming || undefined}>
          Start stream
        </Button.Root>
        <Button.Root variant="secondary" onClick={advanceStep} aria-disabled={!streaming || undefined}>
          {stepIndex + 1 < STEPS.length ? 'Next milestone' : 'Finish stream'}
        </Button.Root>
        <Button.Root variant="secondary" onClick={stopStream} aria-disabled={!streaming || undefined}>
          Stop
        </Button.Root>
        <Button.Root variant="ghost" onClick={triggerError} aria-disabled={!streaming || undefined}>
          Simulate error
        </Button.Root>
      </Stack.Root>
      <Card.Root {...getRegionProps()}>
        <Stack.Root gap="condensed">
          <Stack.Root direction="row" gap="condensed" align="center">
            <Badge.Root tone={status === 'error' ? 'critical' : status === 'complete' ? 'success' : 'neutral'}>
              {status}
            </Badge.Root>
            {activeStep && streaming ? <Text.Root tone="muted">{activeStep.milestone}</Text.Root> : null}
          </Stack.Root>
          <Text.Root>{activeStep ? activeStep.text : 'Press Start stream to test lifecycle announcements.'}</Text.Root>
        </Stack.Root>
      </Card.Root>
    </Stack.Root>
  );
}
