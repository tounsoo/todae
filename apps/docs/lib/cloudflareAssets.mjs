import { basename } from 'node:path';

export const ASSETS_DIR = '.cloudflare/assets';

const EXTENSIONS = {
  'image/png': 'png',
  'image/svg+xml': 'svg',
  'image/x-icon': 'ico',
  'text/plain': 'txt',
  'application/xml': 'xml',
};

export function placePrerendered(file, contentType) {
  if (file === '_not-found.html') return { to: '404.html' };
  if (file.endsWith('.html')) return { to: file };
  const route = file.slice(0, -'.body'.length);
  if (basename(route).includes('.')) return { to: route };
  const extension = EXTENSIONS[contentType];
  if (!extension) throw new Error(`No file extension for ${contentType}, the type of ${file}`);
  return { to: `${route}.${extension}`, servedAt: `/${route}` };
}

export function headersFile({ headers }) {
  return headers
    .map(({ source, headers: pairs }) => {
      if (source !== '/:path*') throw new Error(`A _headers path can't stand for the header source ${source}`);
      return ['/*', ...pairs.map(({ key, value }) => `  ${key}: ${value}`)].join('\n') + '\n';
    })
    .join('');
}

export function redirectsFile({ redirects }, servedWithoutExtension) {
  const lines = redirects
    .filter(({ internal }) => !internal)
    .map(({ source, destination, statusCode }) => {
      if (/[:(*]/.test(source + destination)) throw new Error(`_redirects can't hold the redirect ${source} -> ${destination}`);
      return `${source} ${destination} ${statusCode}`;
    });
  return [...lines, ...servedWithoutExtension.map(({ to, servedAt }) => `${servedAt} /${to} 200`)].map((line) => `${line}\n`).join('');
}
