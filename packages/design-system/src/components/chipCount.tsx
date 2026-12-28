import type { ComponentPropsWithRef } from 'react';
import { useStrings } from '../providers/StringsProvider.js';
import { Chip } from './Chip.js';
import { VisuallyHidden } from './VisuallyHidden.js';

type ChipCountProps = {
  count: number;
  label?: (n: number) => string;
} & Omit<ComponentPropsWithRef<'span'>, 'children'>;

export function ChipCountChip({ count, ...props }: Omit<ChipCountProps, 'label'>) {
  return (
    <Chip.Root {...props} data-overflow="">
      {`+${count}`}
    </Chip.Root>
  );
}

export function ChipCount({ count, label, ...props }: ChipCountProps) {
  const { moreChips } = useStrings();
  return (
    <>
      <ChipCountChip {...props} count={count} aria-hidden />
      <VisuallyHidden.Root>{label?.(count) ?? moreChips(count)}</VisuallyHidden.Root>
    </>
  );
}
