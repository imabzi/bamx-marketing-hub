import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { statusTransition } from '@/lib/content';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { apiMember, assertCan } from '@/lib/session';
import { podcastSchema } from '@/lib/validation';

export const runtime = 'nodejs';

/** Creates a podcast episode (the thumbnail is uploaded separately: ./[id]/thumbnail). */
export const POST = route(async (request) => {
  const member = await apiMember('content.manage');
  const input = podcastSchema.parse(await readJson(request));
  if (input.status !== 'DRAFT') assertCan(member, 'content.publish');
  if (await db.podcast.findFirst({ where: { workspaceId: member.workspaceId, slug: input.slug }, select: { id: true } })) {
    throw new ApiError(409, 'slug_taken', 'This slug is already used by another podcast.');
  }
  const { data, action } = statusTransition('PODCAST', null, input.status, null);
  const podcast = await db.$transaction(async (tx) => {
    const created = await tx.podcast.create({
      data: { ...input, ...data, workspaceId: member.workspaceId, createdById: member.userId, updatedById: member.userId },
    });
    const base = { workspaceId: member.workspaceId, userId: member.userId, metadata: { title: created.title, podcastId: created.id } };
    await logActivity({ ...base, action: 'PODCAST_CREATED' }, tx);
    if (action) await logActivity({ ...base, action }, tx);
    return created;
  });
  return NextResponse.json({ podcast: { id: podcast.id, status: podcast.status } }, { status: 201 });
});
