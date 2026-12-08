import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { statusTransition } from '@/lib/content';
import { db } from '@/lib/db';
import { ApiError, notFound, readJson, route } from '@/lib/http';
import { apiMember, assertCan } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';
import { contentStatusSchema, socialPostSchema } from '@/lib/validation';

export const runtime = 'nodejs';

const label = (post: { title: string | null; caption: string | null; platform: string }) =>
  post.title || post.caption?.slice(0, 60) || `${post.platform.toLowerCase()} post`;

async function load(workspaceId: string, id: string) {
  const post = await db.socialPost.findFirst({ where: { id, workspaceId } });
  if (!post) throw notFound('Social post');
  return post;
}

/** Full edit (all fields) or a quick status change ({ status }). */
export const PATCH = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.manage');
  const post = await load(member.workspaceId, id);
  const body = await readJson(request);
  const statusOnly = body && typeof body === 'object' && Object.keys(body).length === 1 && 'status' in body;
  const input = statusOnly ? contentStatusSchema.parse(body) : socialPostSchema.parse(body);
  if (input.status !== post.status) assertCan(member, 'content.publish');
  if (input.status === 'PUBLISHED' && !post.imageKey) {
    throw new ApiError(409, 'image_required', 'Add an image before publishing — the post image is what the card shows.');
  }
  const { data, action } = statusTransition('SOCIAL_POST', post.status, input.status, post.publishedAt);
  const updated = await db.$transaction(async (tx) => {
    const result = await tx.socialPost.update({ where: { id }, data: { ...input, ...data, updatedById: member.userId } });
    const base = { workspaceId: member.workspaceId, userId: member.userId, metadata: { title: label(result), socialPostId: id } };
    if (!statusOnly) await logActivity({ ...base, action: 'SOCIAL_POST_UPDATED' }, tx);
    if (action) await logActivity({ ...base, action }, tx);
    return result;
  });
  return NextResponse.json({ post: { id, status: updated.status } });
});

export const DELETE = route(async (_request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.delete');
  const post = await load(member.workspaceId, id);
  await db.$transaction(async (tx) => {
    await tx.socialPost.delete({ where: { id } });
    await logActivity({ workspaceId: member.workspaceId, userId: member.userId, action: 'SOCIAL_POST_DELETED', metadata: { title: label(post) } }, tx);
  });
  await storage.deletePrefix(storageKeys.socialPost(member.workspaceId, id)).catch((error) => {
    console.error('[social] image cleanup failed', error);
  });
  return NextResponse.json({ ok: true });
});
