import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getWorkspace, requireMember } from '@/lib/session';
import { PreviewViewer } from './PreviewViewer';

export const metadata: Metadata = { title: 'Preview' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ embed?: string; version?: string }> };

/** The exact public viewer, for drafts and unpublished versions (members only). */
export default async function PreviewPage({ params, searchParams }: Props) {
  const member = await requireMember();
  const { id } = await params;
  const { embed, version: versionParam } = await searchParams;
  const workspace = await getWorkspace();
  const publication = await db.publication.findFirst({ where: { id, workspaceId: member.workspaceId }, include: { currentVersion: true } });
  if (!publication) notFound();
  const version = versionParam
    ? await db.publicationVersion.findFirst({ where: { publicationId: id, versionNumber: Number(versionParam) || -1 } })
    : publication.currentVersion;
  if (!version) notFound();

  return (
    <PreviewViewer
      id={publication.id}
      title={publication.title}
      issue={publication.issue}
      versionNumber={version.versionNumber}
      isCurrent={version.id === publication.currentVersionId}
      pageWidth={version.pageWidth}
      pageHeight={version.pageHeight}
      embed={embed === '1'}
      background={workspace.viewerBackground}
      accent={workspace.accentColor}
    />
  );
}
