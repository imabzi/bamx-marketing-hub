// Direct browser → private Vercel Blob uploads (Vercel Functions accept at most
// 4.5 MB per request body, far below a magazine PDF). This route only issues a
// short-lived client token for ONE server-validated pathname; the browser then
// calls POST /api/uploads with that pathname, and the server validates and
// processes the PDF exactly as for a streamed upload. Nothing here makes a file
// public: the store is private and tokens are only issued to uploaders.
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { env } from '@/lib/env';
import { ApiError, readJson, route } from '@/lib/http';
import { can } from '@/lib/permissions';
import { apiMember } from '@/lib/session';
import { directUploads, INCOMING_PATHNAME } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = route(async (request) => {
  if (!directUploads) throw new ApiError(404, 'not_found', 'Direct uploads are not enabled for this storage provider.');
  const body = (await readJson(request)) as HandleUploadBody;
  // Completion callbacks are not used: the browser finalises via /api/uploads.
  if (body?.type !== 'blob.generate-client-token') throw new ApiError(400, 'invalid_request', 'Unsupported upload request.');

  const member = await apiMember();
  if (!can(member.role, 'publication.create') && !can(member.role, 'publication.replacePdf')) {
    throw new ApiError(403, 'forbidden', 'Your role does not allow uploading PDFs.');
  }

  const result = await handleUpload({
    body,
    request,
    onBeforeGenerateToken: async (pathname) => {
      if (!INCOMING_PATHNAME.test(pathname)) throw new ApiError(400, 'invalid_pathname', 'Invalid upload name.');
      return {
        allowedContentTypes: ['application/pdf'],
        maximumSizeInBytes: env.maxUploadBytes,
        addRandomSuffix: false,
        allowOverwrite: false,
        // Abandoned uploads clean themselves up.
        ttlDays: 1,
      };
    },
  });
  return Response.json(result);
});
