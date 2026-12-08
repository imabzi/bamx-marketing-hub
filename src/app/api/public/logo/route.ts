import { route } from '@/lib/http';
import { getPublicWorkspace } from '@/lib/publicData';
import { serveObject } from '@/lib/serve';

export const runtime = 'nodejs';

/** Workspace brand logo (public: it appears on the public viewer). */
export const GET = route(async (request) => {
  const workspace = await getPublicWorkspace();
  if (!workspace?.logoStorageKey) return new Response('Not found', { status: 404 });
  return serveObject(request, workspace.logoStorageKey, { cacheControl: 'public, max-age=3600', etag: workspace.logoStorageKey });
});
