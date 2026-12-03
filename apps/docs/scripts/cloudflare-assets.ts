import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ASSETS_DIR, headersFile, placePrerendered, redirectsFile } from '../lib/cloudflareAssets.mjs';

type Placed = { to: string; servedAt?: string };

if (process.env.VERCEL) {
  console.log('VERCEL is set, so no Cloudflare assets were written.');
  process.exit(0);
}

const docs = join(import.meta.dirname, '..');
const build = join(docs, '.next');
const app = join(build, 'server', 'app');
const out = join(docs, ASSETS_DIR);

rmSync(out, { recursive: true, force: true });
cpSync(join(docs, 'public'), out, { recursive: true });
cpSync(join(build, 'static'), join(out, '_next', 'static'), { recursive: true });

const servedWithoutExtension: Placed[] = [];
for (const file of readdirSync(app, { recursive: true, encoding: 'utf8' })) {
  if (!file.endsWith('.html') && !file.endsWith('.body')) continue;
  const contentType = file.endsWith('.body')
    ? JSON.parse(readFileSync(join(app, file.replace(/\.body$/, '.meta')), 'utf8')).headers['content-type']
    : 'text/html';
  const placed: Placed = placePrerendered(file, contentType);
  mkdirSync(dirname(join(out, placed.to)), { recursive: true });
  cpSync(join(app, file), join(out, placed.to));
  if (placed.servedAt) servedWithoutExtension.push(placed);
}
servedWithoutExtension.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : 0));

const routes = JSON.parse(readFileSync(join(build, 'routes-manifest.json'), 'utf8'));
writeFileSync(join(out, '_headers'), headersFile(routes));
writeFileSync(join(out, '_redirects'), redirectsFile(routes, servedWithoutExtension));
