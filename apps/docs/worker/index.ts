// The todae Worker's script. The Worker serves the prerendered docs as static assets, which can't run the
// request-time route at /api/[transport], the MCP server: its tools read the docs from disk, and build_tokens
// runs todae-tokens in a child process. So wrangler.jsonc runs this script first for /api/*, and it forwards
// each such request, whatever its method, to the Vercel deployment that runs that route. A GET then gets the
// route's own 405 and a POST its MCP answer, as on Vercel. Every other path is a static asset.
//
// The script imports nothing: the deploy jobs run Wrangler with no install, from a sparse checkout.

export type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** The Vercel deployment that runs /api/[transport], such as https://todae-<team>.vercel.app. */
  MCP_ORIGIN?: string;
  /** Vercel's Protection Bypass for Automation secret, a Worker secret, since the origin asks for Vercel SSO. */
  VERCEL_AUTOMATION_BYPASS_SECRET?: string;
};

/** The request headers the MCP route reads. Cookies, Cloudflare Access's headers and any credential stay here. */
const FORWARDED_REQUEST_HEADERS = ['accept', 'content-type', 'last-event-id', 'mcp-protocol-version', 'mcp-session-id', 'user-agent'];
/** Hop-by-hop and per-host response headers that don't describe the answer. */
const DROPPED_RESPONSE_HEADERS = ['connection', 'keep-alive', 'set-cookie', 'transfer-encoding'];

const NO_STORE = 'no-store, no-transform';

function mcpError(message: string, status = 502): Response {
  return Response.json({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }, { status, headers: { 'cache-control': NO_STORE } });
}

/** A URL, or null for text that isn't one. */
function parse(url: string, base: URL): URL | null {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}

async function forward(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const origin = env.MCP_ORIGIN ? parse(env.MCP_ORIGIN, url) : null;
  if (!origin || origin.origin === url.origin) return mcpError('The MCP server has no origin on this host', 503);
  const target = new URL(url.pathname + url.search, origin);
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  if (env.VERCEL_AUTOMATION_BYPASS_SECRET) headers.set('x-vercel-protection-bypass', env.VERCEL_AUTOMATION_BYPASS_SECRET);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : null,
      redirect: 'manual',
      signal: request.signal,
      // Node's fetch, which the tests run, streams a request body only with this; Workers ignore it.
      duplex: 'half',
    } as RequestInit);
  } catch {
    return mcpError('The MCP server could not be reached');
  }
  // The route never answers 401 or 403, and its only redirects stay on its own host. Either one here is
  // Vercel's SSO turning the Worker away, whose sign-in page means nothing to an MCP client.
  const location = upstream.headers.get('location');
  const moved = location === null ? null : parse(location, target);
  const leaves = location !== null && moved?.origin !== origin.origin;
  if (upstream.status === 401 || upstream.status === 403 || leaves) {
    return mcpError('The MCP server refused this host');
  }
  const out = new Headers(upstream.headers);
  for (const name of DROPPED_RESPONSE_HEADERS) out.delete(name);
  if (moved) out.set('location', new URL(moved.pathname + moved.search + moved.hash, url).href);
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname.startsWith('/api/')) return forward(request, env);
    return env.ASSETS.fetch(request);
  },
};
