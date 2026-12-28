// The published library public API: package.json export entries, then every name those entries
// re-export. JSDoc may document those names and the members of their exported types.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const cache = new Map();

export function publicApi(root) {
  const cached = cache.get(root);
  if (cached) return cached;
  const pkgDir = path.join(root, 'packages/design-system');
  const manifestPath = path.join(pkgDir, 'package.json');
  const files = new Map();
  if (!existsSync(manifestPath)) {
    const empty = { files, has() { return false; } };
    cache.set(root, empty);
    return empty;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entries = entrySources(pkgDir, manifest.exports ?? {});
  const visiting = new Set();
  for (const entry of entries) collect(pkgDir, entry, null, files, visiting);
  const api = {
    files,
    has(file, name) {
      const names = files.get(normalize(file));
      return Boolean(names && (names.has(name) || names.has('*')));
    },
    isPublicFile(file) {
      return files.has(normalize(file));
    },
  };
  cache.set(root, api);
  return api;
}

export function findRepoRoot(from) {
  let dir = path.resolve(from);
  if (!existsSync(dir) || !dir.endsWith(path.sep) && path.extname(dir)) dir = path.dirname(dir);
  while (true) {
    if (existsSync(path.join(dir, 'packages/design-system/package.json')) && existsSync(path.join(dir, 'AGENTS.md'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function entrySources(pkgDir, exportsField) {
  const found = new Set();
  for (const value of Object.values(exportsField)) {
    for (const target of exportTargets(value)) {
      const source = distToSource(pkgDir, target);
      if (source) found.add(source);
    }
  }
  return found;
}

function exportTargets(value) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(exportTargets);
}

function distToSource(pkgDir, target) {
  const cleaned = target.replace(/^\.\//, '');
  if (!cleaned.startsWith('dist/')) return null;
  const withoutDist = cleaned.slice('dist/'.length).replace(/\.d\.ts$/, '').replace(/\.js$/, '');
  const candidates = [
    `src/${withoutDist}.ts`,
    `src/${withoutDist}.tsx`,
    `${withoutDist}.ts`,
    `${withoutDist}.tsx`,
    `src/${withoutDist}.js`,
  ];
  if (withoutDist.startsWith('scripts/')) candidates.unshift(`${withoutDist}.ts`);
  for (const rel of candidates) {
    const full = path.join(pkgDir, rel);
    if (existsSync(full)) return full;
  }
  return null;
}

function collect(pkgDir, file, onlyNames, files, visiting) {
  const key = `${file}::${onlyNames ? [...onlyNames].sort().join(',') : '*'}`;
  if (visiting.has(key)) return;
  visiting.add(key);
  if (!existsSync(file)) return;
  const source = readFileSync(file, 'utf8');
  const local = localExports(source);
  const imported = localImports(source);
  const published = files.get(normalize(file)) ?? new Set();
  files.set(normalize(file), published);

  for (const item of local) {
    if (onlyNames && item.name !== 'default' && !onlyNames.has(item.name) && !onlyNames.has('*')) continue;
    if (item.kind === 'star') {
      const target = resolveImport(file, item.from);
      if (target) collect(pkgDir, target, null, files, visiting);
      published.add('*');
      continue;
    }
    published.add(item.name);
    const from = item.from ?? imported.get(item.imported ?? item.name);
    if (!from) continue;
    const target = resolveImport(file, from);
    if (!target) continue;
    const name = item.imported ?? item.name;
    collect(pkgDir, target, new Set([name]), files, visiting);
  }
}

function localImports(source) {
  const imported = new Map();
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const match of text.matchAll(/^import (type )?\{([^}]+)\} from ['"]([^'"]+)['"]/gms)) {
    for (const part of match[2].split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const bits = cleaned.replace(/^type /, '').split(/\s+as\s+/);
      const local = (bits[1] ?? bits[0]).trim();
      imported.set(local, match[3]);
    }
  }
  return imported;
}

function localExports(source) {
  const items = [];
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const match of text.matchAll(/^export \* from ['"]([^'"]+)['"]/gm)) {
    items.push({ kind: 'star', from: match[1], name: '*' });
  }
  for (const match of text.matchAll(/^export (type )?\{([^}]+)\}(?: from ['"]([^'"]+)['"])?/gm)) {
    const from = match[3] ?? null;
    for (const part of match[2].split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const bits = cleaned.replace(/^type /, '').split(/\s+as\s+/);
      const imported = bits[0].trim();
      const name = (bits[1] ?? bits[0]).trim();
      items.push({ kind: 'named', name, imported, from });
    }
  }
  for (const match of text.matchAll(/^export (?:async )?function (\w+)/gm)) items.push({ kind: 'decl', name: match[1] });
  for (const match of text.matchAll(/^export (?:const|let|var|class|enum) (\w+)/gm)) items.push({ kind: 'decl', name: match[1] });
  for (const match of text.matchAll(/^export (?:type|interface) (\w+)/gm)) items.push({ kind: 'decl', name: match[1] });
  if (/^export default /m.test(text)) items.push({ kind: 'decl', name: 'default' });
  return items;
}

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    base.replace(/\.js$/, '.ts'),
    base.replace(/\.js$/, '.tsx'),
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function normalize(file) {
  return path.resolve(file);
}
