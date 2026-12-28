import { Button } from '../components/Button.js';
import { Tooltip } from '../components/Tooltip.js';
import { useTooltip } from '../hooks/useTooltip.js';

export function HeldTip({ label, open = true }: { label: string; open?: boolean }) {
  const tooltip = useTooltip({ open });
  return (
    <>
      <Button.Root tooltip={false} {...tooltip.getTriggerProps()}>
        {label}
      </Button.Root>
      <Tooltip.Root {...tooltip.getTooltipProps()}>Tip for {label}</Tooltip.Root>
    </>
  );
}
