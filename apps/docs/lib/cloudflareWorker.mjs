import { execFileSync } from 'node:child_process';
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';

export const WORKER_DIR = '.cloudflare/worker';
export const DEFAULT_DOCS_ORIGIN = 'https://todae.omsoo.design';
const PACKAGE = '../../packages/design-system/';
const PACKAGE_LINK = 'node_modules/@tounsoo/todae/';

export function workerFiles(includes, docs) {
  const files = includes
    .filter((glob) => !glob.endsWith('.js'))
    .flatMap((glob) => globSync(glob, { cwd: docs }))
    .map((file) => relative(docs, resolve(docs, file)).split(sep).join('/'));
  return [...new Set(files)].sort().map((from) => {
    const to = from.startsWith(PACKAGE) ? PACKAGE_LINK + from.slice(PACKAGE.length) : from;
    if (to.startsWith('../')) throw new Error(`${from} is outside the docs app and the package, so the Worker can't read it`);
    return { from, to };
  });
}

export function buildWorker({ docs, out, includes }) {
  const config = JSON.parse(readFileSync(join(docs, 'wrangler.jsonc'), 'utf8'));
  const docsOrigin = process.env.DOCS_ORIGIN?.trim().replace(/\/+$/, '') || DEFAULT_DOCS_ORIGIN;
  const scratch = mkdtempSync(join(tmpdir(), 'todae-worker-'));
  try {
    const bundleConfig = join(scratch, 'wrangler.json');
    writeFileSync(
      bundleConfig,
      JSON.stringify({
        name: config.name,
        main: join(docs, 'worker', 'index.ts'),
        compatibility_date: config.compatibility_date,
        compatibility_flags: config.compatibility_flags,
        define: {
          'process.env.DOCS_ORIGIN': JSON.stringify(docsOrigin),
        },
      }),
    );
    rmSync(out, { recursive: true, force: true });
    const wrangler = join(dirname(createRequire(join(docs, 'package.json')).resolve('wrangler/package.json')), 'bin', 'wrangler.js');
    execFileSync(process.execPath, [wrangler, 'deploy', '--dry-run', '--outdir', out, '--config', bundleConfig], {
      cwd: docs,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  rmSync(join(out, 'README.md'), { force: true });
  const files = workerFiles(includes, docs);
  for (const { from, to } of files) {
    mkdirSync(dirname(join(out, to)), { recursive: true });
    cpSync(join(docs, from), join(out, to));
  }
  return files;
}
