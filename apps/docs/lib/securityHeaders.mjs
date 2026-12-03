// Every response, pages and the MCP endpoint alike: no MIME sniffing, no framing by another site, no <base> or
// plugin content, and only the origin in a referrer sent to another site. A script-src would need hashes for
// SiteShell's two inline appearance scripts, so the policy leaves scripts alone.
export const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
];
