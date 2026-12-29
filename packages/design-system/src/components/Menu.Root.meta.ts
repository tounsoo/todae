import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'Menu.Root',
  description:
    'Owns open state for one action menu. Renders no element.',
  props: [
    {
      name: 'open',
      type: 'boolean',
      required: false,
      description: 'Controlled open state.',
    },
    {
      name: 'defaultOpen',
      type: 'boolean',
      required: false,
      description: 'Initial open state when uncontrolled.',
    },
    {
      name: 'onOpenChange',
      type: '(open: boolean, reason: MenuOpenChangeReason) => void',
      required: false,
      description: 'Fires on open and close. reason is trigger, context, escape, outside, select or tab. Leaving open unchanged is a veto.',
    },
    {
      name: 'restoreFocusRef',
      type: 'React.RefObject<HTMLElement | null>',
      required: false,
      description: 'Where focus moves on close or unmount when the trigger is gone or another target should take focus.',
    },
    {
      name: 'children',
      type: 'React.ReactNode',
      required: false,
      description: 'Menu.Trigger, Menu.ContextTrigger and Menu.Content.',
    },
  ],
} as const satisfies ComponentMeta;
