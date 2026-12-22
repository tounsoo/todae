import { buildReport, diffSnapshots, parseSnapshot, renderMarkdown, type ConsumerFile, type Report, type Snapshot } from './consumers.ts';
import { gitFileAt, gitFilesAt, gitRoot, repoPath, resolveCommit } from './git.ts';
import { COMPANY_PREAMBLE, OVERRIDE_TYPES_HEADER, TAILWIND_THEME_HEADER, fail } from './shared.ts';

export type TokenConsumersOptions = {
  /** Git ref for the base commit (default: `origin/main`). */
  base?: string;
  /** Git ref for the head commit (default: `HEAD`). */
  head?: string;
  /** Path to the committed token catalog JSON (default: `tokens.catalog.json`). */
  catalog?: string;
  /** Optional display label used in messages (default: `catalog`). */
  catalogLabel?: string;
  /** Optional hint appended when the catalog is missing at both base and head. */
  catalogHint?: string;
  /** Directories to scan for CSS/TS/TSX consumers (default: `['.']`). */
  sources?: readonly string[];
  /** Directory whose direct `*.module.css` / `*.tsx` files are grouped as components. */
  componentsDir?: string;
  /** Working directory inside the git repository (default: `process.cwd()`). */
  cwd?: string;
  /** Optional prefix stripped from displayed file paths (default: `cwd` relative to git root). */
  stripPrefix?: string;
  /** Optional custom predicate selecting which repo-relative paths to scan. */
  filter?: (path: string) => boolean;
};

export type TokenConsumersResult = {
  base: string;
  head: string;
  baseMissing: boolean;
  report: Report;
  markdown: string;
};

function isIgnoredSegment(path: string): boolean {
  const parts = path.split('/');
  return parts.includes('node_modules') || parts.includes('dist') || parts.includes('.next');
}

function isDefaultConsumerPath(path: string, prefixes: readonly string[]): boolean {
  if (isIgnoredSegment(path)) return false;
  if (
    path.endsWith('.generated.css') ||
    path.endsWith('.test.ts') ||
    path.endsWith('.test.tsx') ||
    path.endsWith('.spec.ts') ||
    path.endsWith('.spec.tsx') ||
    path.endsWith('.d.ts')
  ) {
    return false;
  }
  if (!path.endsWith('.css') && !path.endsWith('.ts') && !path.endsWith('.tsx')) return false;
  if (prefixes.length === 0 || prefixes.includes('')) return true;
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function isGeneratedSource(path: string, source: string): boolean {
  if (path.endsWith('.css') && (source.startsWith(COMPANY_PREAMBLE) || source.startsWith(TAILWIND_THEME_HEADER))) return true;
  if (path.endsWith('.ts') && source.startsWith(OVERRIDE_TYPES_HEADER)) return true;
  return false;
}

function snapshotAt(sha: string, path: string, root: string, label: string): { snapshot: Snapshot; missing: boolean } {
  const text = gitFileAt(sha, path, root);
  if (text === null) return { snapshot: parseSnapshot({ version: 1, tokens: [] }, label), missing: true };
  return { snapshot: parseSnapshot(JSON.parse(text) as unknown, label), missing: false };
}

function loadFiles(
  sha: string,
  tree: 'head' | 'base',
  root: string,
  match: (path: string) => boolean,
): ConsumerFile[] {
  const files: ConsumerFile[] = [];
  for (const path of gitFilesAt(sha, root)) {
    if (!match(path)) continue;
    const source = gitFileAt(sha, path, root);
    if (source === null || isGeneratedSource(path, source)) continue;
    files.push({ path, source, tree });
  }
  return files;
}

/**
 * Compares a committed token catalog between `base` and `head` and reports
 * every component or source file that reads a changed or removed token.
 */
export function reportTokenConsumers(options: TokenConsumersOptions = {}): TokenConsumersResult {
  const cwd = options.cwd ?? process.cwd();
  const root = gitRoot(cwd);
  const baseRef = options.base ?? 'origin/main';
  const headRef = options.head ?? 'HEAD';
  const baseSha = resolveCommit(baseRef, root);
  const headSha = resolveCommit(headRef, root);
  const catalogArg = options.catalog ?? 'tokens.catalog.json';
  const catalogLabel = options.catalogLabel ?? catalogArg;
  const catalogPath = repoPath(catalogArg, cwd, root);
  const sources = (options.sources && options.sources.length > 0 ? options.sources : ['.']).map((dir) => repoPath(dir, cwd, root));
  const componentsDir = options.componentsDir === undefined ? undefined : repoPath(options.componentsDir, cwd, root);
  const cwdPrefix = repoPath('.', cwd, root);
  const stripPrefix = options.stripPrefix ?? (cwdPrefix ? `${cwdPrefix}/` : '');
  const match = options.filter ?? ((path: string) => isDefaultConsumerPath(path, sources));

  const baseCatalog = snapshotAt(baseSha, catalogPath, root, catalogLabel);
  const headCatalog = snapshotAt(headSha, catalogPath, root, catalogLabel);
  if (headCatalog.missing && baseCatalog.missing) {
    const missingHint = options.catalogHint ?? 'Check --catalog or commit the generated file.';
    fail(`${catalogLabel} not found at ${baseRef} or ${headRef}. ${missingHint}`);
  }
  const files = loadFiles(headSha, 'head', root, match);
  if (diffSnapshots(baseCatalog.snapshot, headCatalog.snapshot).some((change) => change.kind === 'removed')) {
    files.push(...loadFiles(baseSha, 'base', root, match));
  }
  const report = buildReport({
    base: baseCatalog.snapshot,
    head: headCatalog.snapshot,
    files,
    componentsDir,
    stripPrefix,
  });
  const markdown = renderMarkdown(report, {
    base: baseSha,
    head: headSha,
    baseMissing: baseCatalog.missing,
    catalog: catalogLabel,
  });
  return { base: baseSha, head: headSha, baseMissing: baseCatalog.missing, report, markdown };
}
