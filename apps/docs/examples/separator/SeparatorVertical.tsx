'use client';

import { Separator } from '@tounsoo/todae/separator';
import { Stack } from '@tounsoo/todae/stack';
import { Text } from '@tounsoo/todae/text';

export default function SeparatorVertical() {
  return (
    <Stack.Root direction="row" align="center">
      <Text.Root>Account</Text.Root>
      <Separator.Root orientation="vertical" />
      <Text.Root>Billing</Text.Root>
      <Separator.Root orientation="vertical" />
      <Text.Root>Security</Text.Root>
    </Stack.Root>
  );
}
