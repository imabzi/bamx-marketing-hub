import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import { Readable } from 'node:stream';
import { assertValidKey, type ByteRange, type StorageDriver } from './types';

/** Azure Blob Storage. The container must have public access disabled. */
export class AzureBlobStorage implements StorageDriver {
  readonly name = 'azure';
  private readonly container: ContainerClient;

  constructor(connectionString: string, containerName: string) {
    this.container = BlobServiceClient.fromConnectionString(connectionString).getContainerClient(containerName);
  }

  async put(key: string, body: Buffer | Readable, options: { contentType: string; size: number }) {
    assertValidKey(key);
    const blob = this.container.getBlockBlobClient(key);
    const headers = { blobHTTPHeaders: { blobContentType: options.contentType } };
    if (Buffer.isBuffer(body)) await blob.uploadData(body, headers);
    else await blob.uploadStream(body, 4 * 1024 * 1024, 4, headers);
  }

  async get(key: string, range?: ByteRange) {
    assertValidKey(key);
    const blob = this.container.getBlobClient(key);
    try {
      const response = range ? await blob.download(range.start, range.end - range.start + 1) : await blob.download();
      const total = response.contentRange ? Number(response.contentRange.split('/')[1]) : Number(response.contentLength ?? 0);
      return {
        stream: response.readableStreamBody as Readable,
        size: total,
        contentType: response.contentType ?? 'application/octet-stream',
      };
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 404) return null;
      throw error;
    }
  }

  async size(key: string) {
    assertValidKey(key);
    try {
      const props = await this.container.getBlobClient(key).getProperties();
      return Number(props.contentLength ?? 0);
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 404) return null;
      throw error;
    }
  }

  async copy(fromKey: string, toKey: string, contentType: string) {
    // Server-side copy needs a SAS URL; streaming keeps the container fully private.
    const source = await this.get(fromKey);
    if (!source) throw new Error(`Missing object ${fromKey}`);
    await this.put(toKey, source.stream, { contentType, size: source.size });
  }

  async delete(key: string) {
    assertValidKey(key);
    await this.container.getBlobClient(key).deleteIfExists();
  }

  async deletePrefix(prefix: string) {
    for await (const blob of this.container.listBlobsFlat({ prefix })) {
      await this.container.getBlobClient(blob.name).deleteIfExists();
    }
  }
}
