// Private cover images and the explicit "download original" action for signed-in
// members. The preview's PDF data is served by ../pdf (never as a download).
import { db } from '@/lib/db';
import { ApiError, route } from '@/lib/http';
import { can } from '@/lib/permissions';
import { serveObject } from '@/lib/serve';
import { apiMember } from '@/lib/session';

export const runtime = 'nodejs';

export const GET = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('publication.view');
  const url = new URL(request.url);
  const kind = url.searchParams.get('kind'); // cover | download
  const versionParam = url.searchParams.get('version');
  if (kind !== 'cover' && kind !== 'download') throw new ApiError(400, 'invalid_kind', 'Unknown file kind.');

  const publication = await db.publication.findFirst({ where: { id, workspaceId: member.workspaceId }, select: { currentVersionId: true } });
  if (!publication) throw new ApiError(404, 'not_found', 'Publication not found.');
  const version = await db.publicationVersion.findFirst({
    where: versionParam ? { publicationId: id, versionNumber: Number(versionParam) || -1 } : { id: publication.currentVersionId ?? '' },
  });
  if (!version) throw new ApiError(404, 'not_found', 'This publication has no PDF yet.');

  if (kind === 'cover') {
    if (!version.coverKey) return new Response('Not found', { status: 404 });
    return serveObject(request, version.coverKey, { cacheControl: 'private, max-age=3600', etag: `${version.sha256}-cover`, contentType: 'image/jpeg' });
  }
  if (!can(member.role, 'publication.downloadOriginal')) throw new ApiError(403, 'forbidden', 'Your role does not allow downloading originals.');
  return serveObject(request, version.storageKey, { cacheControl: 'private, no-store', download: true, fileName: version.fileName, contentType: 'application/pdf' });
});
