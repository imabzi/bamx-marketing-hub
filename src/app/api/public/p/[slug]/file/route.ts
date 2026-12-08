// Public cover (link previews, directory) and — only when allowed — the
// explicit "Download PDF" action. The viewer's PDF data is served by ../pdf.
// Storage locations are never exposed.
import { route } from '@/lib/http';
import { getPublishedPublication } from '@/lib/publicData';
import { serveImage, serveObject } from '@/lib/serve';

export const runtime = 'nodejs';

export const GET = route(async (request, { params }) => {
  const { slug } = await params;
  const found = await getPublishedPublication(slug);
  if (!found) return new Response('Not found', { status: 404 });
  const { publication, version } = found;
  const url = new URL(request.url);
  const kind = url.searchParams.get('kind');

  if (kind === 'cover') {
    if (!version.coverKey) return new Response('Not found', { status: 404 });
    // Card URLs carry the version fingerprint (?v=) and may ask for a resized WebP (?w=).
    return serveImage(request, version.coverKey, `${version.sha256}-cover`, 'image/jpeg');
  }
  if (kind === 'download') {
    if (!publication.allowDownload) return new Response('Downloads are disabled for this publication.', { status: 403 });
    return serveObject(request, version.storageKey, {
      cacheControl: 'no-store',
      download: true,
      fileName: `${publication.slug}.pdf`,
      contentType: 'application/pdf',
    });
  }
  return new Response('Unknown file kind.', { status: 400 });
});
