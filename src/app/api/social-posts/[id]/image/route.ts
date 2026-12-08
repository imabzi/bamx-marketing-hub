import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { socialImageUrl } from '@/lib/content';
import { db } from '@/lib/db';
import { notFound, route } from '@/lib/http';
import { normaliseUploadedImage } from '@/lib/images';
import { apiMember } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';

export const runtime = 'nodejs';

/** Uploads/replaces the post image (raw JPEG/PNG/WebP body, max 4 MB) — stored as an optimised WebP. */
export const POST = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.manage');
  const post = await db.socialPost.findFirst({ where: { id, workspaceId: member.workspaceId } });
  if (!post) throw notFound('Social post');
  const image = await normaliseUploadedImage(Buffer.from(await request.arrayBuffer()));
  const key = storageKeys.socialImage(member.workspaceId, id, randomUUID());
  await storage.put(key, image.buffer, { contentType: 'image/webp', size: image.buffer.length });
  await db.socialPost.update({ where: { id }, data: { imageKey: key, updatedById: member.userId } });
  if (post.imageKey) await storage.delete(post.imageKey).catch(() => undefined);
  return NextResponse.json({ imageUrl: socialImageUrl(id, key), width: image.width, height: image.height });
});
