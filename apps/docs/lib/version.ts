import designSystem from '../../../packages/design-system/package.json';

export const RELEASE = {
  version: designSystem.version,
  changelogHref: 'https://github.com/tounsoo/todae/blob/main/packages/design-system/CHANGELOG.md',
} as const;
