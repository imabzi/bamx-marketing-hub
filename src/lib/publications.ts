// Publication domain operations shared by route handlers.
import type { Upload } from '@/generated/prisma/client';
import { db } from './db';
import { ApiError } from './http';
import { storage, storageKeys } from './storage';

const STALE_UPLOAD_MS = 24 * 60 * 60 * 1000;

export async function getPublicationOr404(workspaceId: string, id: string) {
  const publication = await db.publication.findFirst({ where: { id, workspaceId }, include: { currentVersion: true } });
  if (!publication) throw new ApiError(404, 'not_found', 'Publication not found.');
  return publication;
}

/** A staged upload that belongs to this workspace, was made by this user and is unused. */
export async function getUsableUpload(workspaceId: string, userId: string, uploadId: string) {
  const upload = await db.upload.findFirst({ where: { id: uploadId, workspaceId, createdById: userId, consumedAt: null } });
  if (!upload) throw new ApiError(400, 'upload_missing', 'The uploaded PDF is no longer available. Please upload it again.');
  return upload;
}

export async function assertSlugAvailable(workspaceId: string, slug: string, excludeId?: string) {
  const existing = await db.publication.findFirst({ where: { workspaceId, slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { id: true } });
  if (existing) throw new ApiError(409, 'slug_taken', 'This URL slug is already used by another publication.');
}

export async function assertCollectionInWorkspace(workspaceId: string, collectionId: string | null | undefined) {
  if (!collectionId) return;
  const collection = await db.collection.findFirst({ where: { id: collectionId, workspaceId }, select: { id: true } });
  if (!collection) throw new ApiError(400, 'invalid_collection', 'The selected collection does not exist.');
}

/**
 * Copies a staged upload's objects to their permanent version keys. Storage is
 * not transactional, so this runs before the DB write and the caller removes
 * the copies if the DB write fails.
 */
export async function copyUploadToVersion(workspaceId: string, publicationId: string, versionNumber: number, upload: Upload) {
  const storageKey = storageKeys.version(workspaceId, publicationId, versionNumber);
  const coverKey = upload.coverKey ? storageKeys.versionCover(workspaceId, publicationId, versionNumber) : null;
  await storage.copy(upload.storageKey, storageKey, 'application/pdf');
  if (upload.coverKey && coverKey) await storage.copy(upload.coverKey, coverKey, 'image/jpeg');
  const rollback = async () => {
    await storage.delete(storageKey).catch(() => undefined);
    if (coverKey) await storage.delete(coverKey).catch(() => undefined);
  };
  return { storageKey, coverKey, rollback };
}

export const versionDataFromUpload = (upload: Upload) => ({
  fileName: upload.fileName,
  fileSize: upload.fileSize,
  sha256: upload.sha256,
  pageCount: upload.pageCount,
  pageWidth: upload.pageWidth,
  pageHeight: upload.pageHeight,
  aspectRatio: upload.aspectRatio,
  mixedPageSizes: upload.mixedPageSizes,
});

/** Deletes the staged objects of a consumed upload (best effort). */
export async function discardUploadObjects(upload: Upload) {
  await storage.delete(upload.storageKey).catch(() => undefined);
  if (upload.coverKey) await storage.delete(upload.coverKey).catch(() => undefined);
}

/** Removes uploads that were never turned into a publication/version. */
export async function cleanupStaleUploads(workspaceId: string) {
  const stale = await db.upload.findMany({
    where: { workspaceId, createdAt: { lt: new Date(Date.now() - STALE_UPLOAD_MS) } },
    take: 50,
  });
  for (const upload of stale) {
    if (!upload.consumedAt) await discardUploadObjects(upload);
    await db.upload.delete({ where: { id: upload.id } }).catch(() => undefined);
  }
}
