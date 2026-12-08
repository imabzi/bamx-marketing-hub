// Podcast thumbnail: public for published episodes; signed-in members may also
// see drafts/archived ones (admin lists and previews). Storage keys never leave the server.
import { db } from '@/lib/db';
import { route } from '@/lib/http';
import { getPublicWorkspace } from '@/lib/publicData';
import { serveImage } from '@/lib/serve';
import { getCurrentMember } from '@/lib/session';

export const runtime = 'nodejs';

export const GET = route(async (request, { params }) => {
  const { id } = await params;
  const workspace = await getPublicWorkspace();
  const podcast = workspace ? await db.podcast.findFirst({ where: { id, workspaceId: workspace.id }, select: { status: true, thumbnailKey: true } }) : null;
  if (!podcast?.thumbnailKey) return new Response('Not found', { status: 404 });
  const published = podcast.status === 'PUBLISHED';
  if (!published && !(await getCurrentMember())) return new Response('Not found', { status: 404 });
  return serveImage(request, podcast.thumbnailKey, podcast.thumbnailKey.slice(-24), 'image/webp', { private: !published });
});
