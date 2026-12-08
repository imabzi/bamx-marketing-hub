// PDF data for the admin flipbook preview (drafts, unpublished, any version).
// Members only. Served as byte ranges for the viewer — never as a download.
import { db } from '@/lib/db';
import { ApiError, route } from '@/lib/http';
import { serveViewerData } from '@/lib/serve';
import { apiMember } from '@/lib/session';

export const runtime = 'nodejs';

export const GET = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('publication.view');
  const versionParam = new URL(request.url).searchParams.get('version');

  const publication = await db.publication.findFirst({ where: { id, workspaceId: member.workspaceId }, select: { currentVersionId: true } });
  if (!publication) throw new ApiError(404, 'not_found', 'Publication not found.');
  const version = await db.publicationVersion.findFirst({
    where: versionParam ? { publicationId: id, versionNumber: Number(versionParam) || -1 } : { id: publication.currentVersionId ?? '' },
    select: { storageKey: true, sha256: true },
  });
  if (!version) throw new ApiError(404, 'not_found', 'This publication has no PDF yet.');

  return serveViewerData(request, version.storageKey, version.sha256);
});
