import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { assertValidKey, contentTypeFor, type ByteRange, type StorageDriver } from './types';

/** Private files on local disk (default ./storage, never inside /public). */
export class LocalStorage implements StorageDriver {
  readonly name = 'local';
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(key: string) {
    assertValidKey(key);
    const full = path.resolve(this.root, ...key.split('/'));
    if (!full.startsWith(this.root + path.sep)) throw new Error('Storage key escapes the storage root.');
    return full;
  }

  async put(key: string, body: Buffer | Readable) {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    if (Buffer.isBuffer(body)) await writeFile(file, body);
    else await pipeline(body, createWriteStream(file));
  }

  async get(key: string, range?: ByteRange) {
    const file = this.resolve(key);
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return null;
    const stream = range ? createReadStream(file, { start: range.start, end: range.end }) : createReadStream(file);
    return { stream, size: info.size, contentType: contentTypeFor(key) };
  }

  async size(key: string) {
    const info = await stat(this.resolve(key)).catch(() => null);
    return info?.isFile() ? info.size : null;
  }

  async copy(fromKey: string, toKey: string) {
    const target = this.resolve(toKey);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(this.resolve(fromKey), target);
  }

  async delete(key: string) {
    await rm(this.resolve(key), { force: true });
  }

  async deletePrefix(prefix: string) {
    await rm(this.resolve(prefix.replace(/\/+$/, '')), { recursive: true, force: true });
  }
}
