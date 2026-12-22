import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_startWorker } from 'wrangler';
import { buildWorker, DEFAULT_DOCS_ORIGIN } from '../lib/cloudflareWorker.mjs';
import { MCP_FILES } from '../lib/mcpFiles.mjs';
import { RELEASE } from '../lib/version';

const docs = join(import.meta.dirname, '..');
const WORKER_ORIGIN = DEFAULT_DOCS_ORIGIN;
const priorOrigin = process.env.DOCS_ORIGIN;
process.env.DOCS_ORIGIN = WORKER_ORIGIN;
const next = await import('../app/api/[transport]/route');
if (priorOrigin === undefined) delete process.env.DOCS_ORIGIN;
else process.env.DOCS_ORIGIN = priorOrigin;
const ACME = join(docs, '..', '..', 'packages', 'design-system', 'scripts', '__fixtures__', 'acme');
const METHOD_NOT_ALLOWED = '{"jsonrpc":"2.0","error":{"code":-32000,"message":"Method not allowed."},"id":null}';
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
};

let scratch: string;
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'todae-worker-test-'));
  const out = join(scratch, 'worker');
  const assets = join(scratch, 'assets');
  buildWorker({ docs, out, includes: MCP_FILES });
  mkdirSync(assets);
  writeFileSync(join(assets, 'index.html'), '<h1>Todae</h1>');
  writeFileSync(join(assets, '404.html'), '<h1>Not found</h1>');
  const { $schema: _schema, ...config } = JSON.parse(readFileSync(join(docs, 'wrangler.jsonc'), 'utf8'));
  const configFile = join(scratch, 'wrangler.json');
  writeFileSync(configFile, JSON.stringify({ ...config, main: join(out, 'index.js'), base_dir: out, assets: { ...config.assets, directory: assets } }));
  worker = await unstable_startWorker({ config: configFile, dev: { server: { hostname: '127.0.0.1', port: 0 }, inspector: false, logLevel: 'error', watch: false } });
  await worker.ready;
}, 180_000);

afterAll(async () => {
  await worker?.dispose();
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

async function onWorker(path: string, init?: RequestInit): Promise<Response> {
  return fetch(new URL(path, await worker.url), init);
}

function rpc(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function message(response: Response): Promise<{ result?: unknown; error?: unknown }> {
  expect(response.status).toBe(200);
  const data = (await response.text()).split('\n').find((line) => line.startsWith('data: '));
  if (!data) throw new Error('The answer has no data line');
  return JSON.parse(data.slice('data: '.length));
}

async function both(body: unknown) {
  const request = rpc(body);
  const fromWorker = await message(await onWorker('/api/mcp', request));
  const fromNext = await message(await next.POST(new Request('https://todae.local/api/mcp', request)));
  return { fromWorker, fromNext };
}

function call(name: string, args: unknown) {
  return { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } };
}

function readTree(root: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out[relative(root, full).split('\\').join('/')] = JSON.parse(readFileSync(full, 'utf8'));
    }
  };
  walk(root);
  return out;
}

describe('the todae Worker', () => {
  it("answers a plain GET to /api/mcp with the route's 405", async () => {
    const response = await onWorker('/api/mcp');
    expect(response.status).toBe(405);
    expect(await response.text()).toBe(METHOD_NOT_ALLOWED);
    expect(response.headers.get('content-type')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store, no-transform');
    expect(response.headers.get('allow')).toBeNull();
    expect(Object.fromEntries(Object.keys(SECURITY).map((key) => [key, response.headers.get(key)]))).toEqual(SECURITY);
  });

  it('answers DELETE and HEAD as GET', async () => {
    const deleted = await onWorker('/api/mcp', { method: 'DELETE' });
    expect(deleted.status).toBe(405);
    expect(await deleted.text()).toBe(METHOD_NOT_ALLOWED);
    const head = await onWorker('/api/mcp', { method: 'HEAD' });
    expect(head.status).toBe(405);
    expect(head.headers.get('cache-control')).toBe('no-store, no-transform');
    expect(await head.text()).toBe('');
  });

  it('refuses any other method with an empty 405, and answers OPTIONS with the methods it takes, as Next does', async () => {
    for (const method of ['PUT', 'PATCH']) {
      const refused = await onWorker('/api/mcp', { method, body: '{}' });
      expect(refused.status, method).toBe(405);
      expect(await refused.text(), method).toBe('');
      expect(refused.headers.get('x-content-type-options'), method).toBe('nosniff');
    }
    const options = await onWorker('/api/mcp', { method: 'OPTIONS' });
    expect(options.status).toBe(204);
    expect(options.headers.get('allow')).toBe('DELETE, GET, HEAD, OPTIONS, POST');
    expect(options.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  });

  it('redirects a path that ends in a slash to the path without it, as Next does', async () => {
    for (const method of ['GET', 'POST']) {
      const response = await onWorker('/api/mcp/?probe=1', { method, redirect: 'manual' });
      expect(response.status, method).toBe(308);
      expect(response.headers.get('location'), method).toBe('/api/mcp?probe=1');
      expect(response.headers.get('refresh'), method).toBe('0;url=/api/mcp?probe=1');
      expect(response.headers.get('content-type'), method).toBeNull();
      expect(await response.text(), method).toBe('/api/mcp?probe=1');
    }
  });

  it("answers another name under /api with the route's own 404", async () => {
    const response = await onWorker('/api/other');
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Not found');
    expect(response.headers.get('cache-control')).toBe('no-store, no-transform');
  });

  it('initializes as todae-docs at the released version', async () => {
    const { fromWorker } = await both({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
    });
    expect(fromWorker.result).toMatchObject({ serverInfo: { name: 'todae-docs', version: RELEASE.version } });
  });

  it('lists the same tools as the Next route', async () => {
    const { fromWorker, fromNext } = await both({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect((fromWorker.result as { tools: unknown[] }).tools).toHaveLength(16);
    expect(fromWorker).toEqual(fromNext);
  });

  it('searches the docs as the Next route does', async () => {
    const { fromWorker, fromNext } = await both(call('search_docs', { query: 'date range input' }));
    expect(JSON.stringify(fromWorker)).toContain('field/date-range-input');
    expect(fromWorker).toEqual(fromNext);
  });

  it('reads pages, examples and the changelog as the Next route does, with production docsUrl links', async () => {
    for (const body of [
      call('get_docs_page', { name: 'button' }),
      call('get_example', { page: 'button', file: 'ButtonVariants.tsx' }),
      call('get_changes', { from: '0.1.0' }),
      call('get_contrast_pairs', {}),
      call('check_usage', { code: '<Button>Save</Button>' }),
    ]) {
      const { fromWorker, fromNext } = await both(body);
      const serialized = JSON.stringify(fromWorker);
      expect(serialized, body.params.name).not.toContain('http://localhost:3000');
      if (body.params.name === 'get_docs_page') expect(serialized).toContain(`${WORKER_ORIGIN}/button`);
      expect(fromWorker, body.params.name).toEqual(fromNext);
    }
  });

  it('builds company tokens in the Worker as the Next route does', async () => {
    const { fromWorker, fromNext } = await both(call('build_tokens', { files: readTree(ACME) }));
    expect(JSON.stringify(fromWorker)).toContain('--todae-brand-logo-size');
    expect(fromWorker).toEqual(fromNext);
    const refused = await both(call('build_tokens', { files: readTree(ACME), scope: '.acme { color: red' }));
    expect(JSON.stringify(refused.fromWorker)).toContain('--scope');
    expect(refused.fromWorker).toEqual(refused.fromNext);
  });

  it('serves every other path from the assets', async () => {
    const home = await onWorker('/');
    expect(home.status).toBe(200);
    expect(await home.text()).toBe('<h1>Todae</h1>');
    for (const path of ['/missing', '/api', '/api/mcp/extra']) {
      const missing = await onWorker(path);
      expect(missing.status, path).toBe(404);
      expect(await missing.text(), path).toBe('<h1>Not found</h1>');
    }
  });
});
