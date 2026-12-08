import type { MetadataRoute } from 'next';
import { getPublicWorkspace, publicBaseUrl } from '@/lib/publicData';

export const dynamic = 'force-dynamic';

/** Public site is indexable; admin, sign-in and APIs are not. Domain comes from configuration. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = publicBaseUrl(await getPublicWorkspace());
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/login'] },
    sitemap: `${base}/sitemap.xml`,
  };
}
