import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { podcastThumbnailUrl } from '@/lib/content';
import { db } from '@/lib/db';
import { notFound, route } from '@/lib/http';
import { normaliseUploadedImage } from '@/lib/images';
import { apiMember } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';

export const runtime = 'nodejs';

/** Uploads/replaces the thumbnail (raw JPEG/PNG/WebP body, max 4 MB) — stored as an optimised WebP. */
export const POST = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.manage');
  const podcast = await db.podcast.findFirst({ where: { id, workspaceId: member.workspaceId } });
  if (!podcast) throw notFound('Podcast');
  const image = await normaliseUploadedImage(Buffer.from(await request.arrayBuffer()));
  const key = storageKeys.podcastThumbnail(member.workspaceId, id, randomUUID());
  await storage.put(key, image.buffer, { contentType: 'image/webp', size: image.buffer.length });
  await db.podcast.update({ where: { id }, data: { thumbnailKey: key, updatedById: member.userId } });
  if (podcast.thumbnailKey) await storage.delete(podcast.thumbnailKey).catch(() => undefined);
  return NextResponse.json({ thumbnailUrl: podcastThumbnailUrl(id, key), width: image.width, height: image.height });
});

export const DELETE = route(async (_request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.manage');
  const podcast = await db.podcast.findFirst({ where: { id, workspaceId: member.workspaceId } });
  if (!podcast) throw notFound('Podcast');
  await db.podcast.update({ where: { id }, data: { thumbnailKey: null, updatedById: member.userId } });
  if (podcast.thumbnailKey) await storage.delete(podcast.thumbnailKey).catch(() => undefined);
  return NextResponse.json({ ok: true });
});
