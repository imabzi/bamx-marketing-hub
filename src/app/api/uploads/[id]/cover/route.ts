import { db } from '@/lib/db';
import { route } from '@/lib/http';
import { serveObject } from '@/lib/serve';
import { apiMember } from '@/lib/session';

export const runtime = 'nodejs';

/** Cover preview of a staged upload (wizard step 1), only for its uploader. */
export const GET = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember();
  const upload = await db.upload.findFirst({ where: { id, workspaceId: member.workspaceId, createdById: member.userId } });
  if (!upload?.coverKey) return new Response('Not found', { status: 404 });
  return serveObject(request, upload.coverKey, { cacheControl: 'private, max-age=600', contentType: 'image/jpeg' });
});
