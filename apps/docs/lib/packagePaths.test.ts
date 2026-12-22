import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync(join(process.cwd(), '../../packages/design-system/package.json'), 'utf8')) as {
  exports: Record<string, unknown>;
};
const tsconfig = JSON.parse(readFileSync(join(process.cwd(), 'tsconfig.json'), 'utf8')) as {
  compilerOptions: { paths: Record<string, string[]> };
};

describe('docs resolves the design system from source', () => {
  // Without a mapping, a subpath falls through to dist, which a fresh clone
  // lacks and whose class names the docs' source CSS does not define.
  it('maps every module entry of @tounsoo/todae to its source file', () => {
    const modules = Object.entries(pkg.exports)
      .filter((entry): entry is [string, { default: string }] => typeof entry[1] === 'object' && entry[1] !== null && 'default' in entry[1])
      .map(([key, value]) => ({
        name: key === '.' ? '@tounsoo/todae' : `@tounsoo/todae/${key.slice(2)}`,
        dir: typeof value.default === 'string' && value.default.startsWith('./dist/scripts/') ? 'scripts' : 'src',
      }));
    expect(modules.map((m) => m.name)).toEqual(expect.arrayContaining(['@tounsoo/todae', '@tounsoo/todae/stack', '@tounsoo/todae/text']));
    for (const { name, dir } of modules) {
      const target = tsconfig.compilerOptions.paths[name]?.[0];
      expect(target, name).toMatch(new RegExp(`^\\.\\./\\.\\./packages/design-system/${dir}/.+\\.ts$`));
    }
  });
});
