// ARCHITECTURE.md and CONTRIBUTING.md record inventories the code can contradict: the scripts
// tsconfig.scripts.json compiles, the token-build modules, the tokens-builder exports, the docs
// surfaces that apply ThemeProvider overrides, and whether CI runs bench bundle budgets. A change
// that updates the code and leaves those sentences stale is architecture-doc-sync. The error names
// the doc and the sentence to update.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ARCHITECTURE = 'ARCHITECTURE.md';
const CONTRIBUTING = 'CONTRIBUTING.md';
const TSCONFIG_SCRIPTS = 'packages/design-system/tsconfig.scripts.json';
const TOKENS_DIR = 'packages/design-system/scripts/tokens';
const TOKENS_BUILDER = 'packages/design-system/scripts/tokens-builder.ts';
const BUDGET_TEST = 'apps/bench/src/budget.test.ts';
const DOCS_COMPONENTS = 'apps/docs/components';

const COMPILE_ONLY = /`tsconfig\.scripts\.json` compiles only (.+?)(?:, so|[.;])/;
const TOKENS_BUILDER_EXPORTS = /`scripts\/tokens-builder\.ts` is the published `tokens-builder` entry and exports only[^:]*: ([^.]+)\./;
const THEMES_APPEAR = /Themes appear only inside ([^.]+)\./;
const BENCH_NEVER_IN_CI = /(?:apps\/bench|Performance) is (?:never run|measured on demand),? not in CI|It is not part of CI/;
const BUNDLE_BUDGETS_IN_CI = /bundle-size budgets run in CI|budget\.test\.ts|bundle:check/;

const COMPILE_ALIASES = new Map([
  ['scripts/build-tokens.ts', ['bin', 'build-tokens', 'todae-tokens']],
  ['scripts/tokens-builder.ts', ['tokens-builder']],
  ['scripts/eslint.ts', ['eslint']],
  ['scripts/stylelint.ts', ['stylelint']],
]);

export function checkArchitectureDocSync(root) {
  const problems = [];
  const architecture = read(root, ARCHITECTURE);
  const contributing = read(root, CONTRIBUTING);
  if (architecture === null) {
    problems.push(`${ARCHITECTURE} is missing. Restore it; agents read it before changing Todae.`);
    return problems;
  }
  checkCompileList(root, architecture, problems);
  checkTokenModules(root, architecture, problems);
  checkTokensBuilderExports(root, architecture, problems);
  checkThemeSurfaces(root, architecture, problems);
  checkBenchCi(root, architecture, contributing, problems);
  return problems;
}

function checkCompileList(root, architecture, problems) {
  const tsconfig = readJson(root, TSCONFIG_SCRIPTS);
  if (tsconfig === null) {
    problems.push(`${TSCONFIG_SCRIPTS} is missing. Restore it, then name every compiled script in ${ARCHITECTURE} §Releases.`);
    return;
  }
  const include = Array.isArray(tsconfig.include) ? tsconfig.include.filter((entry) => typeof entry === 'string') : [];
  const match = COMPILE_ONLY.exec(architecture);
  if (!match) {
    problems.push(
      `${ARCHITECTURE} §Releases has no "tsconfig.scripts.json compiles only …" sentence. Name every file ${TSCONFIG_SCRIPTS} includes.`,
    );
    return;
  }
  const claimed = match[1];
  for (const file of include) {
    const aliases = COMPILE_ALIASES.get(file) ?? [path.basename(file, path.extname(file))];
    if (aliases.some((alias) => claimed.includes(alias))) continue;
    problems.push(
      `${ARCHITECTURE} §Releases says tsconfig.scripts.json compiles only ${claimed.trim()}, but ${TSCONFIG_SCRIPTS} includes ${file}. Update that sentence to name every compiled script.`,
    );
  }
}

function checkTokenModules(root, architecture, problems) {
  const dir = path.join(root, TOKENS_DIR);
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
    if (architecture.includes(`\`${name}\``)) continue;
    problems.push(
      `${ARCHITECTURE} §Tokens does not name \`${name}\`, which ${TOKENS_DIR} holds. Add it to the token-build module list.`,
    );
  }
}

function checkTokensBuilderExports(root, architecture, problems) {
  const source = read(root, TOKENS_BUILDER);
  if (source === null) return;
  const exported = valueExports(source);
  const match = TOKENS_BUILDER_EXPORTS.exec(architecture);
  if (!match) {
    problems.push(
      `${ARCHITECTURE} §Tokens has no tokens-builder export list. Name every value \`scripts/tokens-builder.ts\` exports.`,
    );
    return;
  }
  const claimed = match[1];
  for (const name of exported) {
    if (claimed.includes(`\`${name}\``)) continue;
    problems.push(
      `${ARCHITECTURE} §Tokens lists tokens-builder exports as ${claimed.trim()}, which leaves out \`${name}\`. Add \`${name}\` to that list.`,
    );
  }
}

function checkThemeSurfaces(root, architecture, problems) {
  const match = THEMES_APPEAR.exec(architecture);
  const surfaces = themeOverrideSurfaces(root);
  if (surfaces.length === 0) return;
  if (!match) {
    problems.push(
      `${ARCHITECTURE} §Docs has no "Themes appear only inside …" sentence. Name every docs surface that passes ThemeProvider overrides: ${surfaces.join(', ')}.`,
    );
    return;
  }
  const claimed = match[1];
  for (const surface of surfaces) {
    if (surfaceNamed(claimed, surface)) continue;
    problems.push(
      `${ARCHITECTURE} §Docs says themes appear only inside ${claimed.trim()}, but ${surface.file} passes ThemeProvider overrides. Update that sentence to name ${surface.label}.`,
    );
  }
}

function checkBenchCi(root, architecture, contributing, problems) {
  if (!existsSync(path.join(root, BUDGET_TEST))) return;
  if (!rootTestRunsBench(root)) return;
  const tests = section(architecture, 'Tests') ?? architecture;
  if (BENCH_NEVER_IN_CI.test(tests) && !BUNDLE_BUDGETS_IN_CI.test(tests)) {
    problems.push(
      `${ARCHITECTURE} §Tests still says bench or performance is not in CI, but ${BUDGET_TEST} runs in \`pnpm test\`. Distinguish on-demand browser timings from CI bundle budgets.`,
    );
  } else if (!BUNDLE_BUDGETS_IN_CI.test(tests)) {
    problems.push(
      `${ARCHITECTURE} §Tests does not say bundle-size budgets run in CI, but ${BUDGET_TEST} runs in \`pnpm test\`. Update that section.`,
    );
  }
  if (contributing === null) {
    problems.push(`${CONTRIBUTING} is missing. Restore it, and say that bundle budgets run in CI.`);
    return;
  }
  if (BENCH_NEVER_IN_CI.test(contributing) && !BUNDLE_BUDGETS_IN_CI.test(contributing)) {
    problems.push(
      `${CONTRIBUTING} still says bench is not part of CI, but ${BUDGET_TEST} runs in \`pnpm test\`. Distinguish \`pnpm bench\` from CI bundle budgets.`,
    );
  } else if (!BUNDLE_BUDGETS_IN_CI.test(contributing)) {
    problems.push(
      `${CONTRIBUTING} does not mention CI bundle budgets, but ${BUDGET_TEST} runs in \`pnpm test\`. Name \`pnpm bundle:check\` or \`budget.test.ts\`.`,
    );
  }
}

function themeOverrideSurfaces(root) {
  const found = [];
  walk(path.join(root, DOCS_COMPONENTS), (file) => {
    if (!/\.(tsx|ts)$/.test(file) || /\.test\.(tsx|ts)$/.test(file)) return;
    const text = readFileSync(file, 'utf8');
    if (!text.includes('ThemeProvider') || !/\boverrides=/.test(text)) return;
    const rel = path.relative(root, file).split(path.sep).join('/');
    found.push({ file: rel, label: surfaceLabel(rel) });
  });
  return found;
}

function surfaceLabel(file) {
  if (file.endsWith('/Playground.tsx')) return 'the Playground';
  if (file.endsWith('/A2uiSandbox.tsx')) return 'the A2UI live sandbox';
  return path.basename(file, path.extname(file));
}

function surfaceNamed(claimed, surface) {
  if (surface.file.endsWith('/Playground.tsx')) return /\bPlayground\b/.test(claimed);
  if (surface.file.endsWith('/A2uiSandbox.tsx')) return /A2UI/.test(claimed);
  return claimed.includes(surface.label);
}

function rootTestRunsBench(root) {
  const manifest = readJson(root, 'package.json');
  const bench = readJson(root, 'apps/bench/package.json');
  if (manifest === null || bench === null) return false;
  const test = typeof manifest.scripts?.test === 'string' ? manifest.scripts.test : '';
  return /\bpnpm -r\b/.test(test) && typeof bench.scripts?.test === 'string';
}

function valueExports(source) {
  const names = new Set();
  for (const match of source.matchAll(/^export \{([^}]+)\}/gm)) {
    for (const part of match[1].split(',')) {
      const cleaned = part.trim();
      if (cleaned === '' || cleaned.startsWith('type ')) continue;
      const name = cleaned.split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  for (const match of source.matchAll(/^export (?:async )?function (\w+)/gm)) names.add(match[1]);
  for (const match of source.matchAll(/^export const (\w+)/gm)) names.add(match[1]);
  return [...names].sort();
}

function section(text, heading) {
  const start = text.search(new RegExp(`^## ${heading}\\s*$`, 'm'));
  if (start < 0) return null;
  const rest = text.slice(start);
  const next = rest.slice(1).search(/^## /m);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

function walk(dir, visit) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, visit);
    else if (entry.isFile()) visit(full);
  }
}

function read(root, rel) {
  const full = path.join(root, rel);
  return existsSync(full) ? readFileSync(full, 'utf8') : null;
}

function readJson(root, rel) {
  const text = read(root, rel);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
