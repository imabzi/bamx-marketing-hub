import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublishedPublication, publicBaseUrl } from '@/lib/publicData';
import { fullTitle, publicPath } from '@/lib/domain';
import { PublicViewer } from './PublicViewer';

// Unpublishing / replacing a PDF in the Admin takes effect immediately.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublishedPublication(slug);
  if (!found) return { title: 'Publication not found', robots: { index: false } };
  const { publication, workspace, version } = found;
  const title = fullTitle(publication.title, publication.issue);
  const description = publication.description ?? publication.subtitle ?? `Digital publication by ${workspace.name}.`;
  const base = publicBaseUrl(workspace);
  const url = `${base}${publicPath(publication.slug)}`;
  const image = version.coverKey ? `${base}/api/public/p/${publication.slug}/file?kind=cover&v=${version.sha256.slice(0, 12)}` : undefined;
  return {
    title: { absolute: `${title} · BAMX` },
    description,
    alternates: { canonical: url },
    robots: publication.listed ? undefined : { index: false },
    openGraph: { title, description, url, type: 'article', siteName: 'BAMX', images: image ? [{ url: image, alt: `Cover of ${title}` }] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image ? [image] : undefined },
  };
}

export default async function PublicationViewerPage({ params }: Props) {
  const { slug } = await params;
  const found = await getPublishedPublication(slug);
  if (!found) notFound();
  const { publication, workspace, version } = found;

  return (
    <PublicViewer
      slug={publication.slug}
      title={publication.title}
      issue={publication.issue}
      collectionName={publication.collection?.name ?? null}
      allowDownload={publication.allowDownload}
      shareUrl={`${publicBaseUrl(workspace)}${publicPath(publication.slug)}`}
      versionNumber={version.versionNumber}
      pageWidth={version.pageWidth}
      pageHeight={version.pageHeight}
      background={workspace.viewerBackground}
      accent={workspace.accentColor}
    />
  );
}
