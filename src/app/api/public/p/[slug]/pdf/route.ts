// PDF data for the public flipbook. PUBLISHED publications only, no login.
// Resolves the publication's current version — storage keys are never exposed.
import { route } from '@/lib/http';
import { getPublishedPublication } from '@/lib/publicData';
import { serveViewerData } from '@/lib/serve';

export const runtime = 'nodejs';

export const GET = route(async (request, { params }) => {
  const { slug } = await params;
  const found = await getPublishedPublication(slug);
  if (!found) return new Response('Not found', { status: 404 });
  return serveViewerData(request, found.version.storageKey, found.version.sha256);
});
