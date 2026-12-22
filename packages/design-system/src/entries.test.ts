// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build as esbuild } from 'esbuild';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Builds the package fresh into a temp dir, so this never reads a stale dist.
const dist = mkdtempSync(join(tmpdir(), 'todae-dist-'));
beforeAll(async () => {
  // Vitest runs with NODE_ENV=test, which would make Vite emit the dev JSX runtime.
  const env = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    await build({
      configFile: join(import.meta.dirname, '../vite.config.ts'),
      logLevel: 'silent',
      mode: 'production',
      build: { outDir: dist, emptyOutDir: true },
    });
  } finally {
    process.env.NODE_ENV = env;
  }
}, 60_000);
afterAll(() => rmSync(dist, { recursive: true, force: true }));
const read = (file: string) => readFileSync(join(dist, file), 'utf8');
const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')) as {
  exports: Record<string, { types: string; default: string } | string>;
};

function listEntries(dir: string): string[] {
  return readdirSync(join(import.meta.dirname, dir))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .map((file) => file.slice(0, -'.ts'.length))
    .sort();
}

// Every file in src/server is a server-safe entry; vite.config.ts builds each one.
const serverEntries = listEntries('server');
const stringEntries = listEntries('strings');
const expectedEntries = [...serverEntries, ...stringEntries.map((locale) => `strings/${locale}`)];
// Exports that are not server or string entries.
const otherExports = ['.', './field', './todae.css', './dist/todae.css', './tailwind.css', './schema/components.json', './tokens.json', './tokens-builder', './eslint', './stylelint', './test-setup', './SKILL.md', './package.json'];
const docsPathMap = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../../apps/docs/tsconfig.json'), 'utf8')) as { compilerOptions: { paths: Record<string, string[]> } }
).compilerOptions.paths;
const docsPaths = Object.keys(docsPathMap);
const docsOther = ['@tounsoo/todae', '@tounsoo/todae/field', '@tounsoo/todae/todae.css', '@tounsoo/todae/schema/components.json', '@tounsoo/todae/tokens.json', '@tounsoo/todae/tokens-builder', '@tounsoo/todae/eslint', '@tounsoo/todae/stylelint', '@tounsoo/todae/test-setup'];

/** Every file a built module pulls in, following relative imports. */
function closure(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = read(file);
  for (const [, spec] of code.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
    closure(join(file, '..', spec!).replace(/^\//, ''), seen);
  }
  return seen;
}

describe('package entries', () => {
  it('marks the main entry and field subpath as client boundaries', () => {
    expect(read('index.js').startsWith('"use client";')).toBe(true);
    expect(read('field.js').startsWith('"use client";')).toBe(true);
  });

  it('ships ./field with the exact same parts as Field from the main entry', async () => {
    expect(pkg.exports['./field']).toEqual({ types: './dist/field.d.ts', default: './dist/field.js' });
    const [mainField, fieldSubpath] = await Promise.all([
      import('./components/Field.tsx'),
      import('./field.ts'),
    ]);
    expect(Object.keys(fieldSubpath).sort()).toEqual(Object.keys(mainField.Field).sort());
  });

  it.each(serverEntries)('ships %s as a server-safe entry', (name) => {
    const entry = pkg.exports[`./${name}`];
    expect(entry, `package.json exports["./${name}"] for src/server/${name}.ts`).toEqual({ types: `./dist/server/${name}.d.ts`, default: `./dist/${name}.js` });
    for (const file of closure(`${name}.js`)) {
      const code = read(file);
      expect(code, file).not.toMatch(/use client/);
      expect(code, file).not.toMatch(/\buse[A-Z]\w*\b|createContext/);
      expect(code, file).not.toMatch(/\.css["']/);
      for (const [, spec] of code.matchAll(/from\s+["']([^."'][^"']*)["']/g)) expect(spec, file).toBe('react/jsx-runtime');
    }
    expect(readFileSync(join(import.meta.dirname, '../tsconfig.build.json'), 'utf8')).toContain('"include": ["src"]');
  });

  it.each(stringEntries)('ships strings/%s as a dependency-free locale pack', (locale) => {
    const entry = pkg.exports[`./strings/${locale}`];
    expect(entry, `package.json exports["./strings/${locale}"] for src/strings/${locale}.ts`).toEqual({
      types: `./dist/strings/${locale}.d.ts`,
      default: `./dist/strings/${locale}.js`,
    });
    for (const file of closure(`strings/${locale}.js`)) {
      const code = read(file);
      expect(code, file).not.toMatch(/use client/);
      expect(code, file).not.toMatch(/\.css["']/);
      expect([...code.matchAll(/from\s+["']([^."'][^"']*)["']/g)], file).toEqual([]);
    }
  });

  it('keeps only .ts and .test.tsx files in src/strings, which the build and these tests read', () => {
    const other = readdirSync(join(import.meta.dirname, 'strings')).filter(
      (file) => !file.endsWith('.ts') && !file.endsWith('.test.tsx'),
    );
    expect(other, 'Name each locale pack src/strings/<locale>.ts, or move these files out of src/strings').toEqual([]);
  });

  it('keeps only .ts files in src/server, which the build and these tests read', () => {
    const other = readdirSync(join(import.meta.dirname, 'server')).filter((file) => !file.endsWith('.ts'));
    expect(other, 'Name each server entry src/server/<name>.ts, or move these files out of src/server').toEqual([]);
  });

  it('lists every src/server and src/strings file in package.json exports, and nothing else', () => {
    const exported = Object.keys(pkg.exports).filter((key) => !otherExports.includes(key)).map((key) => key.slice(2));
    const missing = expectedEntries.filter((name) => !exported.includes(name));
    const extra = exported.filter((name) => !expectedEntries.includes(name));
    expect(
      { missing, extra },
      'packages/design-system/package.json exports must list each src/server/<name>.ts and src/strings/<locale>.ts. ' +
        'Add the missing names; remove the extra ones, or add a new non-server export to `otherExports` in src/entries.test.ts.',
    ).toEqual({ missing: [], extra: [] });
  });

  it('lists every src/server and src/strings file in the docs tsconfig paths, and nothing else', () => {
    const listed = docsPaths.filter((key) => !docsOther.includes(key)).map((key) => key.slice('@tounsoo/todae/'.length));
    const missing = expectedEntries.filter((name) => !listed.includes(name));
    const extra = listed.filter((name) => !expectedEntries.includes(name));
    expect(
      { missing, extra },
      'apps/docs/tsconfig.json compilerOptions.paths must map each src/server/<name>.ts and src/strings/<locale>.ts. ' +
        'Add the missing names; remove the extra ones, or add a new non-server path to `docsOther` in src/entries.test.ts.',
    ).toEqual({ missing: [], extra: [] });
    for (const name of serverEntries) {
      const target = docsPathMap[`@tounsoo/todae/${name}`];
      if (target) expect(target, `apps/docs/tsconfig.json path for @tounsoo/todae/${name}`).toEqual([`../../packages/design-system/src/server/${name}.ts`]);
    }
    for (const locale of stringEntries) {
      const target = docsPathMap[`@tounsoo/todae/strings/${locale}`];
      if (target) expect(target, `apps/docs/tsconfig.json path for @tounsoo/todae/strings/${locale}`).toEqual([`../../packages/design-system/src/strings/${locale}.ts`]);
    }
  });

  it('declares the todae layer order before any layer is used', () => {
    // A layer's place is fixed where it is first named, so a component rule
    // ahead of this statement would put todae.components below todae.base.
    const css = read('todae.css');
    const order = '@layer todae.reset,todae.base,todae.components;';
    expect(css.startsWith(order)).toBe(true);
    for (const statement of css.match(/@layer [^;{]*;/g)!) expect(statement).toBe(order);
  });

  it('resolves every entry with the default condition, so require() and import() both work', () => {
    // Node's require() of an ES module matches `require` or `default`, never `import`.
    for (const [key, entry] of Object.entries(pkg.exports)) {
      if (typeof entry === 'string') continue;
      expect(Object.keys(entry), key).toEqual(['types', 'default']);
    }
    expect(pkg.exports['./package.json']).toBe('./package.json');
  });

  it('exports the stylesheet by name and by its dist path', () => {
    // postcss-import ignores exports and reads dist/todae.css by path, so
    // that path is exported too for resolvers that enforce exports.
    expect(pkg.exports['./todae.css']).toBe('./dist/todae.css');
    expect(pkg.exports['./dist/todae.css']).toBe('./dist/todae.css');
    expect(pkg.exports['./tailwind.css']).toBe('./dist/tailwind.css');
  });

  it('emits a Tailwind CSS v4 @theme inline bridge in dist/tailwind.css', () => {
    const css = read('tailwind.css');
    expect(css).toContain('@theme inline {');
    expect(css).toContain('  --color-accent-default: var(--todae-color-accent-default);');
    expect(css).toContain('  --spacing-control-x: var(--todae-space-control-x);');
    expect(css).toContain('  --radius-md: var(--todae-radius-md);');
    expect(css).not.toContain('--color-red-500');
    expect(css).not.toContain('--spacing-4');
    expect(css).not.toContain('--todae-button-primary-bg-default');
  });

  it('ships dist/SKILL.md matching skills/todae/SKILL.md', () => {
    expect(pkg.exports['./SKILL.md']).toBe('./dist/SKILL.md');
    const source = readFileSync(join(import.meta.dirname, '../../../skills/todae/SKILL.md'), 'utf8');
    expect(read('SKILL.md')).toBe(source);
  });

  it('exports the consumer ESLint and Stylelint plugins from ./eslint and ./stylelint', () => {
    expect(pkg.exports['./eslint']).toEqual({
      types: './dist/scripts/eslint.d.ts',
      default: './dist/scripts/eslint.js',
    });
    expect(pkg.exports['./stylelint']).toEqual({
      types: './dist/scripts/stylelint.d.ts',
      default: './dist/scripts/stylelint.js',
    });
  });
});

describe('tree shaking', () => {
  // esbuild drops less than Rollup, so code it can drop, every bundler can. The temp dist has no
  // package.json, so these bundles ignore `sideEffects` and test the code itself.
  const bundle = async (contents: string) => {
    const result = await esbuild({
      stdin: { contents, resolveDir: dist },
      bundle: true,
      minify: true,
      write: false,
      format: 'esm',
      external: ['react', 'react-dom', 'react/*', 'react-dom/*'],
      logLevel: 'silent',
    });
    return result.outputFiles[0]!.text;
  };

  it('runs no code when nothing is imported from the main entry', async () => {
    const code = await bundle(`import './index.js';`);
    // Only the imports of React are left.
    expect(code.replace(/import\s*(\{[^}]*\}\s*from\s*)?["'][^"']+["'];?/g, '').trim()).toBe('');
  });

  it('leaves out components that are not imported', async () => {
    expect(await bundle(`export { Dialog } from './index.js';`)).toContain('showModal');
    expect(await bundle(`export { Button } from './index.js';`)).not.toContain('showModal');
  });

  it('ships test-setup without CSS, React, or test-runner imports', () => {
    expect(pkg.exports['./test-setup']).toEqual({ types: './dist/test-setup.d.ts', default: './dist/test-setup.js' });
    for (const file of closure('test-setup.js')) {
      const code = read(file);
      expect(code, file).not.toMatch(/use client/);
      expect(code, file).not.toMatch(/\.css["']/);
      expect(code, file).not.toMatch(/from\s+["'](?:react|vitest)/);
    }
  });

  it('runs no code when nothing is imported from a locale pack and keeps locale packs out of the main entry', async () => {
    const mainFiles = closure('index.js');
    for (const locale of stringEntries) {
      expect((await bundle(`import './strings/${locale}.js';`)).trim()).toBe('');
      const shared = [...closure(`strings/${locale}.js`)].filter((file) => mainFiles.has(file));
      expect(shared, `strings/${locale}.js must not share files with index.js`).toEqual([]);
    }
  });

  it('runs no code when nothing is imported from the field entry and tree-shakes unused Field controls', async () => {
    const bare = await bundle(`import './field.js';`);
    expect(bare.replace(/import\s*(\{[^}]*\}\s*from\s*)?["'][^"']+["'];?/g, '').trim()).toBe('');

    const subpath = await bundle(`import * as Field from './field.js'; export const used = [Field.Root, Field.TextInput];`);
    const main = await bundle(`import { Field } from './index.js'; export const used = [Field.Root, Field.TextInput];`);
    expect(subpath).not.toContain('PlainDate');
    expect(subpath).not.toContain('one-time-code');
    expect(Buffer.byteLength(subpath)).toBeLessThan(Buffer.byteLength(main) * 0.25);
  });

  it('marks only stylesheets and test-setup as having side effects', () => {
    expect((pkg as { sideEffects?: unknown }).sideEffects).toEqual(['*.css', './dist/test-setup.js']);
  });
});
