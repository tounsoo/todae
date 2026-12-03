import { afterEach, describe, expect, it, vi } from 'vitest';
import * as route from '../app/api/[transport]/route';
import worker, { type Env } from './index';

const PUBLIC = 'https://todae.omsoo.design';
const ORIGIN = 'https://todae-origin.example';
const ENDPOINT = `${PUBLIC}/api/mcp`;
const INITIALIZE = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'worker-test', version: '0' } },
});
const MCP_HEADERS = { accept: 'application/json, text/event-stream', 'content-type': 'application/json' };

const assets = vi.fn(async (_request: Request) => new Response('asset', { status: 404 }));

function env(vars: Partial<Env> = {}): Env {
  return { ASSETS: { fetch: assets }, MCP_ORIGIN: ORIGIN, VERCEL_AUTOMATION_BYPASS_SECRET: 'bypass', ...vars };
}

/** What Vercel runs for /api/[transport]: the route module itself. */
async function vercel(request: Request): Promise<Response> {
  const handler = route[request.method as 'GET' | 'POST' | 'DELETE'];
  if (!handler) return new Response(null, { status: 405 });
  return handler(request);
}

/** The origin the Worker reaches, recording what it was sent. */
function serveOrigin(answer: (request: Request) => Promise<Response> = vercel) {
  const seen: Request[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    seen.push(request.clone());
    return answer(request);
  });
  return seen;
}

afterEach(() => {
  vi.unstubAllGlobals();
  assets.mockClear();
});

describe('the Worker at /api/mcp', () => {
  it('answers a plain GET with the route’s 405 and body', async () => {
    serveOrigin();
    const direct = await vercel(new Request(ENDPOINT));
    const response = await worker.fetch(new Request(ENDPOINT), env());
    expect(response.status).toBe(405);
    expect(direct.status).toBe(405);
    expect(await response.text()).toBe(await direct.text());
    expect(response.headers.get('allow')).toBe(direct.headers.get('allow'));
    expect(response.headers.get('cache-control')).toBe('no-store, no-transform');
    expect(assets).not.toHaveBeenCalled();
  });

  it('answers an MCP initialize as todae-docs', async () => {
    serveOrigin();
    const response = await worker.fetch(new Request(ENDPOINT, { method: 'POST', headers: MCP_HEADERS, body: INITIALIZE }), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    const text = await response.text();
    expect(text).toContain('"id":1');
    expect(text).toContain('"serverInfo":{"name":"todae-docs"');
  });

  it('sends the origin the MCP headers and the bypass secret, and nothing that signs the caller in', async () => {
    const seen = serveOrigin();
    await worker.fetch(
      new Request(`${ENDPOINT}?x=1`, {
        method: 'POST',
        headers: {
          ...MCP_HEADERS,
          'mcp-protocol-version': '2025-06-18',
          cookie: 'CF_Authorization=jwt',
          'cf-access-jwt-assertion': 'jwt',
          authorization: 'Bearer token',
        },
        body: INITIALIZE,
      }),
      env(),
    );
    const [sent] = seen;
    expect(sent?.url).toBe(`${ORIGIN}/api/mcp?x=1`);
    expect(sent?.headers.get('mcp-protocol-version')).toBe('2025-06-18');
    expect(sent?.headers.get('x-vercel-protection-bypass')).toBe('bypass');
    expect(sent?.headers.get('cookie')).toBeNull();
    expect(sent?.headers.get('cf-access-jwt-assertion')).toBeNull();
    expect(sent?.headers.get('authorization')).toBeNull();
    expect(await sent?.text()).toBe(INITIALIZE);
  });

  it('answers a JSON-RPC error when Vercel SSO turns the Worker away', async () => {
    serveOrigin(async () => new Response(null, { status: 302, headers: { location: 'https://vercel.com/sso-api?url=x' } }));
    const response = await worker.fetch(new Request(ENDPOINT), env({ VERCEL_AUTOMATION_BYPASS_SECRET: undefined }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ jsonrpc: '2.0', error: { code: -32000, message: 'The MCP server refused this host' }, id: null });
  });

  it('keeps a redirect on the route’s own host on the public host', async () => {
    serveOrigin(async () => new Response(null, { status: 308, headers: { location: `${ORIGIN}/api/mcp` } }));
    const response = await worker.fetch(new Request(`${ENDPOINT}/`), env());
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe(ENDPOINT);
  });

  it('answers a JSON-RPC error when the origin sends a location it can’t parse', async () => {
    serveOrigin(async () => new Response(null, { status: 302, headers: { location: 'http://[' } }));
    const response = await worker.fetch(new Request(ENDPOINT), env());
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { message: 'The MCP server refused this host' } });
  });

  it('answers 503 when no origin is set', async () => {
    const response = await worker.fetch(new Request(ENDPOINT), env({ MCP_ORIGIN: undefined }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { message: 'The MCP server has no origin on this host' } });
  });

  it('answers 503 rather than calling itself when the origin is its own host', async () => {
    const seen = serveOrigin();
    const response = await worker.fetch(new Request(ENDPOINT), env({ MCP_ORIGIN: PUBLIC }));
    expect(response.status).toBe(503);
    expect(seen).toEqual([]);
  });
});

describe('the Worker elsewhere', () => {
  it('serves every other path from the assets', async () => {
    const seen = serveOrigin();
    for (const path of ['/', '/mcp', '/api', '/apis', '/button']) {
      const response = await worker.fetch(new Request(`${PUBLIC}${path}`), env());
      expect(await response.text()).toBe('asset');
    }
    expect(assets).toHaveBeenCalledTimes(5);
    expect(seen).toEqual([]);
  });
});
