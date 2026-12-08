import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAnalyticsSummary, getDeviceBreakdown, getPageViewCounts } from '@/lib/analytics';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { publicBaseUrl } from '@/lib/publicData';
import { coverUrl, getActivity } from '@/lib/queries';
import { getWorkspace, requireMember } from '@/lib/session';
import { PublicationDetail, type DetailData } from './PublicationDetail';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string; replace?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const publication = await db.publication.findUnique({ where: { id }, select: { title: true } });
  return { title: publication?.title ?? 'Publication' };
}

const userName = (user: { name: string | null; email: string } | null) => (user ? user.name || user.email : null);

export default async function PublicationPage({ params, searchParams }: Props) {
  const member = await requireMember();
  const { id } = await params;
  const { edit, replace } = await searchParams;
  const workspace = await getWorkspace();

  const publication = await db.publication.findFirst({
    where: { id, workspaceId: member.workspaceId },
    include: {
      collection: { select: { id: true, name: true } },
      createdBy: { select: { name: true, email: true } },
      updatedBy: { select: { name: true, email: true } },
      versions: { orderBy: { versionNumber: 'desc' }, include: { uploadedBy: { select: { name: true, email: true } } } },
    },
  });
  if (!publication) notFound();
  const current = publication.versions.find((v) => v.id === publication.currentVersionId) ?? null;

  const [activity, collections, analytics, pageViews, devices] = await Promise.all([
    getActivity(member.workspaceId, { publicationId: id, take: 30 }),
    db.collection.findMany({ where: { workspaceId: member.workspaceId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    member.permissions['analytics.view'] ? getAnalyticsSummary(member.workspaceId, id) : Promise.resolve(null),
    member.permissions['analytics.view'] && current ? getPageViewCounts(id, current.versionNumber) : Promise.resolve([]),
    member.permissions['analytics.view'] ? getDeviceBreakdown(id) : Promise.resolve([]),
  ]);

  const data: DetailData = {
    id: publication.id,
    title: publication.title,
    subtitle: publication.subtitle,
    issue: publication.issue,
    slug: publication.slug,
    status: publication.status,
    description: publication.description,
    language: publication.language,
    publicationDate: publication.publicationDate?.toISOString().slice(0, 10) ?? null,
    collectionId: publication.collection?.id ?? null,
    collectionName: publication.collection?.name ?? null,
    allowDownload: publication.allowDownload,
    listed: publication.listed,
    createdAt: publication.createdAt.toISOString(),
    updatedAt: publication.updatedAt.toISOString(),
    publishedAt: publication.publishedAt?.toISOString() ?? null,
    createdBy: userName(publication.createdBy),
    updatedBy: userName(publication.updatedBy),
    viewCount: publication.viewCount,
    coverUrl: current?.coverKey ? coverUrl(id, current.versionNumber) : null,
    current: current
      ? { versionNumber: current.versionNumber, pageCount: current.pageCount, pageWidth: current.pageWidth, pageHeight: current.pageHeight, aspectRatio: current.aspectRatio, fileSize: current.fileSize, fileName: current.fileName, mixedPageSizes: current.mixedPageSizes }
      : null,
    versions: publication.versions.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      fileName: v.fileName,
      fileSize: v.fileSize,
      pageCount: v.pageCount,
      pageWidth: v.pageWidth,
      pageHeight: v.pageHeight,
      uploadedBy: userName(v.uploadedBy),
      createdAt: v.createdAt.toISOString(),
      isCurrent: v.id === publication.currentVersionId,
    })),
  };

  return (
    <PublicationDetail
      publication={data}
      activity={activity.items}
      analytics={analytics}
      pageViews={pageViews}
      devices={devices}
      collections={collections}
      publicBaseUrl={publicBaseUrl(workspace)}
      maxBytes={env.maxUploadBytes}
      openEdit={edit === '1'}
      openReplace={replace === '1'}
    />
  );
}
