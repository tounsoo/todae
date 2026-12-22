import { BASIC_CATALOG_ID } from './interpreter';

export type A2uiSampleId = 'welcome' | 'deploy' | 'review';

export type A2uiSample = {
  id: A2uiSampleId;
  messages: unknown[];
};

export const A2UI_SAMPLES: readonly A2uiSample[] = [
  {
    id: 'welcome',
    messages: [
      { version: '1.0', createSurface: { surfaceId: 'main', catalogId: BASIC_CATALOG_ID } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'main',
          components: [
            { id: 'root', component: 'Card', child: 'body' },
            { id: 'body', component: 'Column', children: ['header', 'rule', 'heading-input', 'footer'] },
            { id: 'header', component: 'Row', align: 'center', children: ['badge-icon', 'title', 'sep', 'subtitle'] },
            { id: 'badge-icon', component: 'Icon', name: 'check' },
            { id: 'title', component: 'Text', text: { '@path': '/title' } },
            { id: 'sep', component: 'Divider', axis: 'vertical' },
            { id: 'subtitle', component: 'Text', variant: 'caption', text: 'A2UI v1.0 surface' },
            { id: 'rule', component: 'Divider', axis: 'horizontal' },
            {
              id: 'heading-input',
              component: 'TextField',
              label: 'Headline',
              placeholder: 'Type to update the bound title',
              value: { '@path': '/title' },
            },
            { id: 'footer', component: 'Row', justify: 'end', children: ['reset-btn', 'save-btn'] },
            { id: 'reset-label', component: 'Text', text: 'Dismiss' },
            {
              id: 'reset-btn',
              component: 'Button',
              child: 'reset-label',
              variant: 'borderless',
              action: { event: { name: 'dismiss' } },
            },
            { id: 'save-label', component: 'Text', text: 'Save' },
            {
              id: 'save-btn',
              component: 'Button',
              child: 'save-label',
              variant: 'primary',
              action: { event: { name: 'save', context: { title: { '@path': '/title' } } } },
            },
          ],
        },
      },
      { version: '1.0', updateDataModel: { surfaceId: 'main', path: '/', value: { title: 'Welcome to Todae' } } },
    ],
  },
  {
    id: 'deploy',
    messages: [
      { version: '1.0', createSurface: { surfaceId: 'release', catalogId: BASIC_CATALOG_ID } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'release',
          components: [
            { id: 'root', component: 'Card', child: 'form' },
            { id: 'form', component: 'Column', children: ['heading', 'env', 'rollout', 'date', 'notes', 'notify', 'actions'] },
            { id: 'heading', component: 'Text', text: 'Schedule rollout' },
            {
              id: 'env',
              component: 'ChoicePicker',
              label: 'Target environment',
              displayStyle: 'chips',
              variant: 'mutuallyExclusive',
              options: [
                { label: 'Staging', value: 'staging' },
                { label: 'Canary', value: 'canary' },
                { label: 'Production', value: 'production' },
              ],
              value: { '@path': '/env' },
            },
            {
              id: 'rollout',
              component: 'Slider',
              label: 'Traffic percentage',
              min: 0,
              max: 100,
              steps: 10,
              value: { '@path': '/rollout' },
            },
            {
              id: 'date',
              component: 'DateTimeInput',
              label: 'Release date',
              enableDate: true,
              value: { '@path': '/date' },
            },
            {
              id: 'notes',
              component: 'TextField',
              label: 'Release summary',
              variant: 'longText',
              placeholder: 'Key changes in this release',
              value: { '@path': '/notes' },
            },
            { id: 'notify', component: 'CheckBox', label: 'Notify #releases channel', value: { '@path': '/notify' } },
            { id: 'actions', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['caption', 'ship'] },
            { id: 'caption', component: 'Text', variant: 'caption', text: 'Tokens paint every control' },
            { id: 'ship-label', component: 'Text', text: 'Queue rollout' },
            {
              id: 'ship',
              component: 'Button',
              child: 'ship-label',
              variant: 'primary',
              action: {
                event: {
                  name: 'queue_rollout',
                  context: {
                    env: { '@path': '/env' },
                    rollout: { '@path': '/rollout' },
                    date: { '@path': '/date' },
                    notify: { '@path': '/notify' },
                  },
                },
              },
            },
          ],
        },
      },
      {
        version: '1.0',
        updateDataModel: {
          surfaceId: 'release',
          path: '/',
          value: { env: ['staging'], rollout: 20, date: '2026-11-15', notes: 'Vertical separator support.', notify: true },
        },
      },
    ],
  },
  {
    id: 'review',
    messages: [
      { version: '1.0', createSurface: { surfaceId: 'review', catalogId: BASIC_CATALOG_ID } },
      {
        version: '1.0',
        updateComponents: {
          surfaceId: 'review',
          components: [
            { id: 'root', component: 'Card', child: 'layout' },
            { id: 'layout', component: 'Column', children: ['tabs', 'rule', 'bar'] },
            {
              id: 'tabs',
              component: 'Tabs',
              tabs: [
                { title: 'Summary', child: 'summary-list' },
                { title: 'Reviewers', child: 'reviewer-picker' },
              ],
            },
            { id: 'summary-list', component: 'List', direction: 'vertical', children: ['item-1', 'item-2'] },
            { id: 'item-1', component: 'Text', text: '14 components mapped to Todae primitives' },
            { id: 'item-2', component: 'Text', variant: 'caption', text: 'No theme values on the wire' },
            {
              id: 'reviewer-picker',
              component: 'ChoicePicker',
              label: 'Assign reviewers',
              filterable: true,
              variant: 'multipleSelection',
              options: [
                { label: 'Ada Lovelace', value: 'ada' },
                { label: 'Grace Hopper', value: 'grace' },
                { label: 'Mina Park', value: 'mina' },
              ],
              value: { '@path': '/reviewers' },
            },
            { id: 'rule', component: 'Divider', axis: 'horizontal' },
            { id: 'bar', component: 'Row', justify: 'spaceBetween', align: 'center', children: ['status', 'confirm-modal'] },
            { id: 'status', component: 'Text', variant: 'caption', text: 'Ready to approve' },
            { id: 'confirm-modal', component: 'Modal', trigger: 'open-btn', content: 'modal-body' },
            { id: 'open-label', component: 'Text', text: 'Approve…' },
            { id: 'open-btn', component: 'Button', child: 'open-label', variant: 'primary' },
            { id: 'modal-body', component: 'Column', children: ['modal-text', 'modal-approve'] },
            { id: 'modal-text', component: 'Text', text: 'Confirm approval with the selected reviewers?' },
            { id: 'modal-approve-label', component: 'Text', text: 'Confirm approval' },
            {
              id: 'modal-approve',
              component: 'Button',
              child: 'modal-approve-label',
              variant: 'primary',
              action: { event: { name: 'approve', context: { reviewers: { '@path': '/reviewers' } } } },
            },
          ],
        },
      },
      { version: '1.0', updateDataModel: { surfaceId: 'review', path: '/', value: { reviewers: ['ada'] } } },
    ],
  },
];

export function formatA2uiSample(id: A2uiSampleId): string {
  const sample = A2UI_SAMPLES.find((entry) => entry.id === id) ?? A2UI_SAMPLES[0]!;
  return `${JSON.stringify(sample.messages, null, 2)}\n`;
}
