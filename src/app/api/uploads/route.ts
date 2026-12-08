// Step 1 of "new publication" and "replace PDF": receives the PDF, validates it
// on the server and stores it privately as a staged Upload. Two ways in:
//  - raw PDF request body (local/S3/Azure storage), or
//  - JSON { pathname, fileName } for a PDF the browser already uploaded to the
//    private Vercel Blob store (see ./blob/route.ts) — Vercel limits request
//    bodies to 4.5 MB. It is read back and validated exactly the same way.
// After the PDF is received, progress stages are streamed back as NDJSON.
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { ApiError, readJson, route } from '@/lib/http';
import { can } from '@/lib/permissions';
import { inspectPdf, looksLikePdf, PdfValidationError } from '@/lib/pdfInspect';
import { cleanupStaleUploads } from '@/lib/publications';
import { receiveStream, receiveUpload, sanitizeFileName, type ReceivedFile } from '@/lib/receiveUpload';
import { apiMember } from '@/lib/session';
import { directUploads, INCOMING_PATHNAME, storage, storageKeys } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Tells the browser how to send the PDF. */
export const GET = route(async () => {
  await apiMember();
  return Response.json({ direct: directUploads });
});

/** Reads a browser direct upload back from the private store into a temp file. */
async function receiveIncoming(request: Request) {
  if (!directUploads) throw new ApiError(400, 'invalid_request', 'Direct uploads are not enabled.');
  const body = (await readJson(request)) as { pathname?: unknown; fileName?: unknown };
  if (typeof body?.pathname !== 'string' || !INCOMING_PATHNAME.test(body.pathname)) {
    throw new ApiError(400, 'invalid_pathname', 'Invalid upload reference.');
  }
  const incomingKey = body.pathname;
  const object = await storage.get(incomingKey);
  if (!object) throw new ApiError(400, 'upload_missing', 'The uploaded PDF could not be found. Please upload it again.');
  try {
    const file = await receiveStream(Readable.toWeb(object.stream) as ReadableStream<Uint8Array>, object.size, env.maxUploadBytes);
    return { file, incomingKey, fileName: sanitizeFileName(typeof body.fileName === 'string' ? body.fileName : null) };
  } catch (error) {
    await storage.delete(incomingKey).catch(() => undefined);
    throw error;
  }
}

export const POST = route(async (request) => {
  const member = await apiMember();
  if (!can(member.role, 'publication.create') && !can(member.role, 'publication.replacePdf')) {
    throw new ApiError(403, 'forbidden', 'Your role does not allow uploading PDFs.');
  }

  let file: ReceivedFile;
  let fileName: string;
  let incomingKey: string | null = null;
  if ((request.headers.get('content-type') ?? '').startsWith('application/json')) {
    ({ file, fileName, incomingKey } = await receiveIncoming(request));
  } else {
    fileName = sanitizeFileName(request.headers.get('x-file-name'));
    file = await receiveUpload(request, env.maxUploadBytes);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      const keys: string[] = [];
      try {
        send({ stage: 'validating', message: 'Checking the file…' });
        if (!looksLikePdf(file.head)) throw new PdfValidationError('This file is not a PDF. Please choose a .pdf file.');

        send({ stage: 'inspecting', message: 'Reading pages and dimensions…' });
        const data = await readFile(file.path);
        const inspection = await inspectPdf(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), { cover: true });
        send({ stage: 'cover', message: `Found ${inspection.pageCount} pages · cover generated` });

        send({ stage: 'storing', message: 'Storing the PDF privately…' });
        const upload = await db.upload.create({
          data: {
            workspaceId: member.workspaceId,
            createdById: member.userId,
            storageKey: 'pending',
            fileName,
            fileSize: file.size,
            sha256: file.sha256,
            pageCount: inspection.pageCount,
            pageWidth: inspection.pageWidth,
            pageHeight: inspection.pageHeight,
            aspectRatio: inspection.aspectRatio,
            mixedPageSizes: inspection.mixedPageSizes,
          },
        });
        const storageKey = storageKeys.upload(member.workspaceId, upload.id);
        keys.push(storageKey);
        if (incomingKey) {
          // Already in the private store: server-side copy, no re-upload.
          await storage.copy(incomingKey, storageKey, 'application/pdf');
        } else {
          // Stream from the temp file: PDF.js transferred (detached) `data` to its worker.
          await storage.put(storageKey, createReadStream(file.path), { contentType: 'application/pdf', size: file.size });
        }
        let coverKey: string | null = null;
        if (inspection.cover) {
          coverKey = storageKeys.uploadCover(member.workspaceId, upload.id);
          keys.push(coverKey);
          await storage.put(coverKey, inspection.cover, { contentType: 'image/jpeg', size: inspection.cover.length });
        }
        await db.upload.update({ where: { id: upload.id }, data: { storageKey, coverKey } });

        send({
          stage: 'done',
          upload: {
            id: upload.id,
            fileName,
            fileSize: file.size,
            pageCount: inspection.pageCount,
            pageWidth: inspection.pageWidth,
            pageHeight: inspection.pageHeight,
            aspectRatio: inspection.aspectRatio,
            mixedPageSizes: inspection.mixedPageSizes,
            hasCover: Boolean(coverKey),
          },
        });
      } catch (error) {
        for (const key of keys) await storage.delete(key).catch(() => undefined);
        if (error instanceof PdfValidationError) send({ stage: 'error', message: error.message });
        else {
          console.error('[upload] processing failed', error);
          send({ stage: 'error', message: 'The PDF could not be processed or stored. Please try again.' });
        }
      } finally {
        await file.cleanup();
        if (incomingKey) await storage.delete(incomingKey).catch(() => undefined);
        controller.close();
        cleanupStaleUploads(member.workspaceId).catch((error) => console.warn('[upload] cleanup failed', error));
      }
    },
  });

  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
});
