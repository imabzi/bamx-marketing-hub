import type { MetadataRoute } from 'next';
import { marketingHub } from '@/content/marketingHub';
import { publicPath } from '@/lib/domain';
import { getPublicWorkspace, publicBaseUrl } from '@/lib/publicData';
import { listPublishedPublications } from '@/lib/publicPublications';

export const dynamic = 'force-dynamic';

/** Public pages only (home, library pages, projects, listed published publications). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicBaseUrl(await getPublicWorkspace());
  const publications = await listPublishedPublications();
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/publications`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/podcasts`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/social-media`, changeFrequency: 'weekly', priority: 0.6 },
    ...marketingHub.projects.map((project) => ({ url: `${base}/projects/${project.slug}`, changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...publications.map((publication) => ({
      url: `${base}${publicPath(publication.slug)}`,
      lastModified: publication.date ?? undefined,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ];
}
