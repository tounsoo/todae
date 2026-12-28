import { readPage, type ReadOptions } from './read';

export const GUIDES = {
  'get-started': 'guides/get-started',
  'build-on-todae': 'guides/build-on-todae',
  tokens: 'tokens',
  'css-layers': 'guides/css-layers',
  composition: 'composition',
  platform: 'platform',
  performance: 'guides/performance',
  mcp: 'mcp',
  a2ui: 'guides/a2ui',
} as const;

export type GuideTopic = keyof typeof GUIDES;

export const GUIDE_TOPICS = Object.keys(GUIDES) as [GuideTopic, ...GuideTopic[]];

export function getGuide(topic: GuideTopic, options?: ReadOptions) {
  const page = readPage(GUIDES[topic], {
    ...options,
    ...(topic === 'a2ui' && !options?.section ? { whole: true } : {}),
  });
  return { topic, ...page };
}
