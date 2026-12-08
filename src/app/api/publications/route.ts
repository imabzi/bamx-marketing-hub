import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { can } from '@/lib/permissions';
import {
  assertCollectionInWorkspace,
  assertSlugAvailable,
  copyUploadToVersion,
  discardUploadObjects,
  getUsableUpload,
  versionDataFromUpload,
} from '@/lib/publications';
import { apiMember } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';
import { createPublicationSchema } from '@/lib/validation';

export const runtime = 'nodejs';

/** Creates a publication (version 1) from a staged upload. */
export const POST = route(async (request) => {
  const member = await apiMember('publication.create');
  const input = createPublicationSchema.parse(await readJson(request));
  if (input.publish && !can(member.role, 'publication.publish')) throw new ApiError(403, 'forbidden', 'Your role does not allow publishing.');

  await assertSlugAvailable(member.workspaceId, input.slug);
  await assertCollectionInWorkspace(member.workspaceId, input.collectionId);
  const upload = await getUsableUpload(member.workspaceId, member.userId, input.uploadId);

  const { uploadId: _uploadId, publish, ...fields } = input; // uploadId is not a Publication column
  const publication = await db.publication.create({
    data: { ...fields, workspaceId: member.workspaceId, createdById: member.userId, updatedById: member.userId },
  });

  let copied: Awaited<ReturnType<typeof copyUploadToVersion>> | null = null;
  try {
    copied = await copyUploadToVersion(member.workspaceId, publication.id, 1, upload);
    const result = await db.$transaction(async (tx) => {
      const version = await tx.publicationVersion.create({
        data: {
          ...versionDataFromUpload(upload),
          publicationId: publication.id,
          versionNumber: 1,
          storageKey: copied!.storageKey,
          coverKey: copied!.coverKey,
          uploadedById: member.userId,
        },
      });
      const updated = await tx.publication.update({
        where: { id: publication.id },
        data: {
          currentVersionId: version.id,
          ...(publish ? { status: 'PUBLISHED', publishedAt: new Date() } : {}),
        },
      });
      await tx.upload.update({ where: { id: upload.id }, data: { consumedAt: new Date() } });
      const base = { workspaceId: member.workspaceId, userId: member.userId, publicationId: publication.id };
      await logActivity({ ...base, action: 'PUBLICATION_CREATED', metadata: { title: publication.title } }, tx);
      await logActivity({ ...base, action: 'PDF_UPLOADED', metadata: { title: publication.title, versionNumber: 1, pageCount: upload.pageCount, fileName: upload.fileName } }, tx);
      if (publish) await logActivity({ ...base, action: 'PUBLICATION_PUBLISHED', metadata: { title: publication.title } }, tx);
      return updated;
    });
    await discardUploadObjects(upload);
    return NextResponse.json({ publication: { id: result.id, slug: result.slug, status: result.status } }, { status: 201 });
  } catch (error) {
    // Undo the half-created publication so the user can simply retry.
    await copied?.rollback();
    await db.publication.delete({ where: { id: publication.id } }).catch(() => undefined);
    await storage.deletePrefix(storageKeys.publication(member.workspaceId, publication.id)).catch(() => undefined);
    throw error;
  }
});
