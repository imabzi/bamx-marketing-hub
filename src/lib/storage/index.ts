import { AzureBlobStorage } from './azure';
import { LocalStorage } from './local';
import { S3Storage } from './s3';
import type { StorageDriver } from './types';
import { VercelBlobStorage } from './vercelBlob';

export * from './types';

function createStorage(): StorageDriver {
  // On Vercel the filesystem is temporary: default to Blob and never allow local.
  const provider = (process.env.STORAGE_PROVIDER || (process.env.VERCEL ? 'vercel-blob' : 'local')).toLowerCase();
  switch (provider) {
    case 'local':
      if (process.env.VERCEL) throw new Error('STORAGE_PROVIDER=local cannot be used on Vercel (files would be lost). Use vercel-blob.');
      return new LocalStorage(process.env.STORAGE_LOCAL_DIR || './storage');
    case 'vercel-blob':
      return new VercelBlobStorage(process.env.BLOB_READ_WRITE_TOKEN || undefined);
    case 's3': {
      const bucket = process.env.STORAGE_BUCKET;
      if (!bucket) throw new Error('STORAGE_BUCKET is required when STORAGE_PROVIDER=s3');
      return new S3Storage({
        bucket,
        region: process.env.STORAGE_REGION || 'us-east-1',
        endpoint: process.env.STORAGE_ENDPOINT,
        accessKeyId: process.env.STORAGE_ACCESS_KEY,
        secretAccessKey: process.env.STORAGE_SECRET_KEY,
        forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === 'true',
      });
    }
    case 'azure': {
      const connection = process.env.AZURE_STORAGE_CONNECTION_STRING;
      const container = process.env.AZURE_STORAGE_CONTAINER;
      if (!connection || !container) throw new Error('AZURE_STORAGE_CONNECTION_STRING and AZURE_STORAGE_CONTAINER are required when STORAGE_PROVIDER=azure');
      return new AzureBlobStorage(connection, container);
    }
    default:
      throw new Error(`Unknown STORAGE_PROVIDER "${provider}" (expected local, vercel-blob, s3 or azure)`);
  }
}

const globalForStorage = globalThis as unknown as { storage?: StorageDriver };
export const storage = globalForStorage.storage ?? createStorage();
globalForStorage.storage = storage;

/**
 * Vercel Functions accept request bodies of at most 4.5 MB, so with Blob the
 * browser uploads the PDF straight to the private store (see /api/uploads/blob)
 * and the server then processes it from there.
 */
export const directUploads = storage.name === 'vercel-blob';

/** The only pathnames a browser may upload to (a random UUID chosen by the browser). */
export const INCOMING_PATHNAME = /^incoming\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/;

/** All object keys live under the workspace id; user file names never appear in keys. */
export const storageKeys = {
  /** Browser direct uploads land here before server-side validation (expire after 1 day). */
  incoming: (token: string) => `incoming/${token}.pdf`,
  upload: (workspaceId: string, uploadId: string) => `${workspaceId}/uploads/${uploadId}/original.pdf`,
  uploadCover: (workspaceId: string, uploadId: string) => `${workspaceId}/uploads/${uploadId}/cover.jpg`,
  publication: (workspaceId: string, publicationId: string) => `${workspaceId}/publications/${publicationId}/`,
  version: (workspaceId: string, publicationId: string, versionNumber: number) =>
    `${workspaceId}/publications/${publicationId}/versions/${versionNumber}/original.pdf`,
  versionCover: (workspaceId: string, publicationId: string, versionNumber: number) =>
    `${workspaceId}/publications/${publicationId}/versions/${versionNumber}/cover.jpg`,
  logo: (workspaceId: string, id: string, ext: string) => `${workspaceId}/branding/logo-${id}.${ext}`,
  podcast: (workspaceId: string, podcastId: string) => `${workspaceId}/podcasts/${podcastId}/`,
  podcastThumbnail: (workspaceId: string, podcastId: string, id: string) => `${workspaceId}/podcasts/${podcastId}/thumbnail-${id}.webp`,
  socialPost: (workspaceId: string, postId: string) => `${workspaceId}/social/${postId}/`,
  socialImage: (workspaceId: string, postId: string, id: string) => `${workspaceId}/social/${postId}/image-${id}.webp`,
};
