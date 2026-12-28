import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function packageFile(cwd: string, ...path: string[]): string | undefined {
  return [join(cwd, 'node_modules', '@tounsoo', 'todae', ...path), join(cwd, '..', '..', 'packages', 'design-system', ...path)].find(
    (file) => existsSync(file),
  );
}
