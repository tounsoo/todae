import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const builtEntry = fileURLToPath(new URL('../../../packages/design-system/dist/index.js', import.meta.url));

export default function requireBuiltPackage(): void {
  if (!existsSync(builtEntry)) {
    throw new Error('The docs unit tests import the built @tounsoo/todae. Run `pnpm build:ds` first, then run the tests again.');
  }
}
