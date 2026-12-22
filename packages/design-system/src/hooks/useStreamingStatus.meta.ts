import type { ComponentMeta } from '../meta.ts';

export const meta = {
  name: 'useStreamingStatus',
  description:
    'useStreamingStatus(options) returns { announceMilestone, getRegionProps }. It announces streaming response start, throttled milestones, optional heartbeats, and completion, cancellation, or assertive errors through useAnnouncer, without turning the streaming container into a live region. Spread getRegionProps() onto the streaming container to set aria-busy while streaming.',
  props: [
    {
      name: 'status',
      type: '"idle" | "streaming" | "complete" | "stopped" | "error"',
      required: true,
      description: 'Current lifecycle phase of the streaming response.',
    },
    {
      name: 'milestone',
      type: 'string',
      required: false,
      description:
        'Current milestone or step label, announced politely at most once per throttleMs while status is "streaming".',
    },
    {
      name: 'throttleMs',
      type: 'number',
      required: false,
      default: '3000',
      description: 'Minimum milliseconds between polite milestone announcements while streaming.',
    },
    {
      name: 'heartbeatMs',
      type: 'number | false',
      required: false,
      default: 'false',
      description:
        'Milliseconds between periodic polite progress reminders when no announcement has fired while streaming. false disables heartbeats.',
    },
    {
      name: 'startedMessage',
      type: 'string',
      required: false,
      description:
        'Read politely when status enters "streaming". Default is the messageStarted string from StringsProvider. An empty string reads nothing.',
    },
    {
      name: 'progressMessage',
      type: 'string',
      required: false,
      description:
        'Read politely on each heartbeat while streaming. Default is non-empty startedMessage, or messageStarted from StringsProvider. An empty string reads nothing.',
    },
    {
      name: 'completeMessage',
      type: 'string',
      required: false,
      description:
        'Read politely when status leaves "streaming" into "complete". Default is the messageFinished string from StringsProvider. An empty string reads nothing.',
    },
    {
      name: 'stoppedMessage',
      type: 'string',
      required: false,
      description: 'Read politely when status leaves "streaming" into "stopped". Silent unless provided.',
    },
    {
      name: 'errorMessage',
      type: 'string',
      required: false,
      description: 'Read assertively when status transitions into "error". Silent unless provided.',
    },
  ],
} as const satisfies ComponentMeta;
