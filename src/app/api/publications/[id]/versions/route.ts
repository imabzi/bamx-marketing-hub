import { NextResponse } from 'next/server';
import { z } from 'zod';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { copyUploadToVersion, discardUploadObjects, getPublicationOr404, getUsableUpload, versionDataFromUpload } from '@/lib/publications';
import { apiMember } from '@/lib/session';

export const runtime = 'nodejs';

const schema = z.object({ uploadId: z.string().min(1) });

/**
 * Replace PDF: adds a new version and makes it current. The public URL (slug)
 * is untouched and previous versions are kept.
 */
export const POST = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('publication.replacePdf');
  const publication = await getPublicationOr404(member.workspaceId, id);
  if (publication.status === 'ARCHIVED') throw new ApiError(409, 'archived', 'Restore the publication before replacing its PDF.');
  const { uploadId } = schema.parse(await readJson(request));
  const upload = await getUsableUpload(member.workspaceId, member.userId, uploadId);

  const latest = await db.publicationVersion.aggregate({ where: { publicationId: id }, _max: { versionNumber: true } });
  const versionNumber = (latest._max.versionNumber ?? 0) + 1;
  const copied = await copyUploadToVersion(member.workspaceId, id, versionNumber, upload);

  try {
    const version = await db.$transaction(async (tx) => {
      const created = await tx.publicationVersion.create({
        data: { ...versionDataFromUpload(upload), publicationId: id, versionNumber, storageKey: copied.storageKey, coverKey: copied.coverKey, uploadedById: member.userId },
      });
      await tx.publication.update({ where: { id }, data: { currentVersionId: created.id, updatedById: member.userId } });
      await tx.upload.update({ where: { id: upload.id }, data: { consumedAt: new Date() } });
      await logActivity(
        {
          workspaceId: member.workspaceId,
          userId: member.userId,
          publicationId: id,
          action: publication.currentVersionId ? 'PDF_REPLACED' : 'PDF_UPLOADED',
          metadata: { title: publication.title, versionNumber, pageCount: upload.pageCount, fileName: upload.fileName },
        },
        tx,
      );
      return created;
    });
    await discardUploadObjects(upload);
    return NextResponse.json({ version: { id: version.id, versionNumber } }, { status: 201 });
  } catch (error) {
    await copied.rollback();
    throw error;
  }
});
