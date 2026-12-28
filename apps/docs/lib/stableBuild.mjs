import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const NAME = 'StableBuild';
// Orders [key, value] pairs by key, by code unit, so the order doesn't depend on the locale.
const byKey = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

export function sortConnections(compilation) {
  const { moduleGraph } = compilation;
  for (const module of compilation.modules) {
    const connections = moduleGraph.getOutgoingConnections(module);
    if (connections.size < 2) continue;
    const blocks = new Map();
    const visit = (block) => {
      blocks.set(block, blocks.size);
      for (const child of block.blocks ?? []) visit(child);
    };
    visit(module);
    const key = (connection) => {
      const { dependency } = connection;
      if (!dependency) return [Infinity, Infinity];
      return [blocks.get(moduleGraph.getParentBlock(dependency)) ?? Infinity, moduleGraph.getParentBlockIndex(dependency)];
    };
    const sorted = [...connections].map((connection) => [key(connection), connection]);
    sorted.sort(([a], [b]) => a[0] - b[0] || a[1] - b[1]);
    connections.clear();
    for (const [, connection] of sorted) connections.add(connection);
  }
}

export function sortEntries(compilation) {
  const sorted = [...compilation.entries].sort(byKey);
  compilation.entries.clear();
  for (const [name, entry] of sorted) compilation.entries.set(name, entry);
}

export function sortCssModuleExports(result) {
  if (!result.exports) return result;
  const exports = Object.fromEntries(Object.entries(result.exports).sort(byKey));
  return { ...result, exports };
}

export function sortPrerenderManifest(manifest) {
  const sorted = { ...manifest };
  for (const key of ['routes', 'dynamicRoutes']) {
    if (manifest[key]) sorted[key] = Object.fromEntries(Object.entries(manifest[key]).sort(byKey));
  }
  if (Array.isArray(manifest.notFoundRoutes)) sorted.notFoundRoutes = [...manifest.notFoundRoutes].sort();
  return sorted;
}

let lightning = null;

const sortedLightningCss = {
  transformCss(options) {
    if (!lightning) throw new Error(`${NAME}: Next's SWC bindings weren't loaded before the first CSS file.`);
    return sortCssModuleExports(lightning.transform(options));
  },
};

export function stableBuild(config) {
  // Next loads its SWC bindings before it builds the webpack config, so this resolves before any loader runs.
  require('next/dist/build/swc')
    .loadBindings()
    .then((bindings) => {
      lightning = bindings.css.lightning;
    });
  let loaders = 0;
  for (const loader of lightningCssLoaders(config.module.rules)) {
    loader.options = { ...loader.options, implementation: sortedLightningCss };
    loaders += 1;
  }
  // A Next upgrade that moves the loader would otherwise bring the churn back without a word.
  if (!loaders) throw new Error(`${NAME}: Next's Lightning CSS loader wasn't found in the webpack rules.`);
  config.plugins.push({
    apply(compiler) {
      // Before Next's own finishMake step, which walks the connections.
      compiler.hooks.finishMake.tap({ name: NAME, stage: -100 }, sortConnections);
      // Webpack makes the chunks right after this hook.
      compiler.hooks.compilation.tap(NAME, (compilation) => {
        compilation.hooks.beforeChunks.tap(NAME, () => sortEntries(compilation));
      });
    },
  });
  return config;
}

export function* lightningCssLoaders(rules) {
  for (const rule of rules ?? []) {
    if (!rule || typeof rule !== 'object') continue;
    yield* lightningCssLoaders(rule.oneOf);
    yield* lightningCssLoaders(rule.rules);
    for (const use of [rule.use].flat()) {
      if (use && typeof use === 'object' && /[\\/]lightningcss-loader[\\/]/.test(use.loader ?? '')) yield use;
    }
  }
}
