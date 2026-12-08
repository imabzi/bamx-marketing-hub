import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { statusTransition } from '@/lib/content';
import { db } from '@/lib/db';
import { ApiError, notFound, readJson, route } from '@/lib/http';
import { apiMember, assertCan } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';
import { contentStatusSchema, podcastSchema } from '@/lib/validation';

export const runtime = 'nodejs';

async function load(workspaceId: string, id: string) {
  const podcast = await db.podcast.findFirst({ where: { id, workspaceId } });
  if (!podcast) throw notFound('Podcast');
  return podcast;
}

/** Full edit (all fields) or a quick status change ({ status }). */
export const PATCH = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.manage');
  const podcast = await load(member.workspaceId, id);
  const body = await readJson(request);
  const statusOnly = body && typeof body === 'object' && Object.keys(body).length === 1 && 'status' in body;
  const input = statusOnly ? contentStatusSchema.parse(body) : podcastSchema.parse(body);
  if (input.status !== podcast.status) assertCan(member, 'content.publish');
  const slug = 'slug' in input ? (input.slug as string) : podcast.slug;
  if (slug !== podcast.slug) {
    const taken = await db.podcast.findFirst({ where: { workspaceId: member.workspaceId, slug, NOT: { id } }, select: { id: true } });
    if (taken) throw new ApiError(409, 'slug_taken', 'This slug is already used by another podcast.');
  }
  const { data, action } = statusTransition('PODCAST', podcast.status, input.status, podcast.publishedAt);
  const updated = await db.$transaction(async (tx) => {
    const result = await tx.podcast.update({ where: { id }, data: { ...input, ...data, updatedById: member.userId } });
    const base = { workspaceId: member.workspaceId, userId: member.userId, metadata: { title: result.title, podcastId: id } };
    if (!statusOnly) await logActivity({ ...base, action: 'PODCAST_UPDATED' }, tx);
    if (action) await logActivity({ ...base, action }, tx);
    return result;
  });
  return NextResponse.json({ podcast: { id, status: updated.status } });
});

export const DELETE = route(async (_request, { params }) => {
  const { id } = await params;
  const member = await apiMember('content.delete');
  const podcast = await load(member.workspaceId, id);
  await db.$transaction(async (tx) => {
    await tx.podcast.delete({ where: { id } });
    await logActivity({ workspaceId: member.workspaceId, userId: member.userId, action: 'PODCAST_DELETED', metadata: { title: podcast.title } }, tx);
  });
  await storage.deletePrefix(storageKeys.podcast(member.workspaceId, id)).catch((error) => {
    console.error('[podcasts] thumbnail cleanup failed', error);
  });
  return NextResponse.json({ ok: true });
});
