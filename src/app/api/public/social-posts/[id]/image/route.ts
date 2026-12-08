// Social post image: public for published posts; signed-in members may also see
// drafts/archived ones (admin lists). Storage keys never leave the server.
import { db } from '@/lib/db';
import { route } from '@/lib/http';
import { getPublicWorkspace } from '@/lib/publicData';
import { serveImage } from '@/lib/serve';
import { getCurrentMember } from '@/lib/session';

export const runtime = 'nodejs';

export const GET = route(async (request, { params }) => {
  const { id } = await params;
  const workspace = await getPublicWorkspace();
  const post = workspace ? await db.socialPost.findFirst({ where: { id, workspaceId: workspace.id }, select: { status: true, imageKey: true } }) : null;
  if (!post?.imageKey) return new Response('Not found', { status: 404 });
  const published = post.status === 'PUBLISHED';
  if (!published && !(await getCurrentMember())) return new Response('Not found', { status: 404 });
  return serveImage(request, post.imageKey, post.imageKey.slice(-24), 'image/webp', { private: !published });
});
