import type { MetadataRoute } from 'next';
import { DOCS_ORIGIN } from '../lib/origin';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${DOCS_ORIGIN}/sitemap.xml`,
  };
}
