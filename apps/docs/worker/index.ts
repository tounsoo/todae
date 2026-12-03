import { runInProcess } from '../lib/docs-mcp/build';
import { createMcpRoute } from '../lib/docs-mcp/route';
import { SECURITY_HEADERS } from '../lib/securityHeaders.mjs';

type Env = { ASSETS: { fetch(request: Request): Promise<Response> } };

const route = createMcpRoute({ run: runInProcess });
const TRANSPORT = /^\/api\/[^/]+$/;
const TRANSPORT_WITH_SLASH = /^\/api\/[^/]+\/$/;
const ALLOW = 'DELETE, GET, HEAD, OPTIONS, POST';

function secured(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const { key, value } of SECURITY_HEADERS) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function withoutSlash(url: URL): Response {
  const location = `${url.pathname.slice(0, -1)}${url.search}`;
  return new Response(new TextEncoder().encode(location), { status: 308, headers: { location, refresh: `0;url=${location}` } });
}

async function answer(request: Request): Promise<Response> {
  switch (request.method) {
    case 'GET':
    case 'DELETE':
      return route.GET(request);
    case 'HEAD': {
      const response = await route.GET(new Request(request.url, { method: 'GET', headers: request.headers }));
      await response.body?.cancel();
      return new Response(null, { status: response.status, statusText: response.statusText, headers: response.headers });
    }
    case 'POST':
      return route.POST(request);
    case 'OPTIONS':
      return new Response(null, { status: 204, headers: { allow: ALLOW } });
    default:
      return new Response(null, { status: 405 });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (TRANSPORT_WITH_SLASH.test(url.pathname)) return withoutSlash(url);
    if (!TRANSPORT.test(url.pathname)) return env.ASSETS.fetch(request);
    return secured(await answer(request));
  },
};
