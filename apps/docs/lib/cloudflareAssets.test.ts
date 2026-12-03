import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ASSETS_DIR, headersFile, placePrerendered, redirectsFile } from './cloudflareAssets.mjs';

const docsRoot = join(import.meta.dirname, '..');

describe('placePrerendered', () => {
  it('serves each prerendered page at its own path and the not-found page as 404.html', () => {
    expect(placePrerendered('index.html', 'text/html')).toEqual({ to: 'index.html' });
    expect(placePrerendered('ko/field/date-input.html', 'text/html')).toEqual({ to: 'ko/field/date-input.html' });
    expect(placePrerendered('_not-found.html', 'text/html')).toEqual({ to: '404.html' });
  });

  it('keeps a route body whose name has an extension, and gives one without an extension its type and a rewrite', () => {
    expect(placePrerendered('favicon.ico.body', 'image/x-icon')).toEqual({ to: 'favicon.ico' });
    expect(placePrerendered('brand/mark.svg.body', 'image/svg+xml')).toEqual({ to: 'brand/mark.svg' });
    expect(placePrerendered('og/en.body', 'image/png')).toEqual({ to: 'og/en.png', servedAt: '/og/en' });
    expect(placePrerendered('og/ko/field/textarea.body', 'image/png')).toEqual({
      to: 'og/ko/field/textarea.png',
      servedAt: '/og/ko/field/textarea',
    });
  });

  it('refuses a route body of a type it has no extension for', () => {
    expect(() => placePrerendered('og/en.body', 'application/octet-stream')).toThrow('application/octet-stream');
  });
});

describe('headersFile', () => {
  it('sends the headers next.config.mjs sets on every path', () => {
    const manifest = {
      headers: [
        {
          source: '/:path*',
          headers: [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          ],
        },
      ],
    };
    expect(headersFile(manifest)).toBe("/*\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: frame-ancestors 'none'\n");
  });

  it('refuses a header source it cannot write as a _headers path', () => {
    expect(() => headersFile({ headers: [{ source: '/docs/:slug', headers: [] }] })).toThrow('/docs/:slug');
  });
});

describe('redirectsFile', () => {
  it("writes Next's own redirects with their status, then a rewrite for each route body served without its extension", () => {
    const manifest = {
      redirects: [
        { source: '/:path+/', destination: '/:path+', internal: true, statusCode: 308 },
        { source: '/combobox', destination: '/recipes/combobox', statusCode: 308 },
        { source: '/ko/combobox', destination: '/ko/recipes/combobox', statusCode: 308 },
      ],
    };
    expect(redirectsFile(manifest, [{ to: 'og/en.png', servedAt: '/og/en' }])).toBe(
      '/combobox /recipes/combobox 308\n/ko/combobox /ko/recipes/combobox 308\n/og/en /og/en.png 200\n',
    );
  });

  it('refuses a redirect with parameters, which _redirects reads differently', () => {
    expect(() => redirectsFile({ redirects: [{ source: '/old/:slug', destination: '/new/:slug', statusCode: 308 }] }, [])).toThrow(
      '/old/:slug',
    );
  });
});

describe('scripts/cloudflare-assets.ts', () => {
  it("does nothing inside vercel build, so a Cloudflare limit can't fail a Vercel deploy", () => {
    const output = execFileSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', join(docsRoot, 'scripts', 'cloudflare-assets.ts')],
      { env: { ...process.env, VERCEL: '1' }, encoding: 'utf8' },
    );
    expect(output).toBe('VERCEL is set, so no Cloudflare assets were written.\n');
  });
});

describe('wrangler.jsonc', () => {
  it('serves the assembled assets from the todae Worker, runs its script first for /api/*, and the 404 page for a missing path', () => {
    const { config, error } = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync(join(docsRoot, 'wrangler.jsonc'), 'utf8'));
    expect(error).toBeUndefined();
    expect(config.name).toBe('todae');
    expect(config.main).toBe('./worker/index.ts');
    expect(config.assets).toEqual({
      directory: `./${ASSETS_DIR}`,
      binding: 'ASSETS',
      run_worker_first: ['/api/*'],
      not_found_handling: '404-page',
      html_handling: 'auto-trailing-slash',
    });
    expect(config.workers_dev).toBe(true);
    expect(config.preview_urls).toBe(true);
    // Previews don't inherit vars, so production and previews forward to the same origin.
    expect(config.vars).toEqual({ MCP_ORIGIN: expect.stringMatching(/^https:\/\/todae-[a-z0-9-]+\.vercel\.app$/) });
    expect(config.previews).toEqual({ vars: config.vars });
  });

  it('deploys a script that the deploy jobs check out and that imports nothing', () => {
    const script = readFileSync(join(docsRoot, 'worker', 'index.ts'), 'utf8');
    expect(script).not.toMatch(/^\s*import\s/m);
    for (const workflow of ['ci.yml', 'cloudflare-deploy.yml']) {
      const text = readFileSync(join(docsRoot, '..', '..', '.github', 'workflows', workflow), 'utf8');
      expect(text, workflow).toContain('            apps/docs/wrangler.jsonc\n            apps/docs/worker/index.ts\n');
    }
  });
});
