import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { apiMember } from '@/lib/session';
import { collectionSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export const POST = route(async (request) => {
  const member = await apiMember('collection.manage');
  const input = collectionSchema.parse(await readJson(request));
  const exists = await db.collection.findUnique({ where: { workspaceId_slug: { workspaceId: member.workspaceId, slug: input.slug } } });
  if (exists) throw new ApiError(409, 'slug_taken', 'A collection with this slug already exists.');
  const collection = await db.$transaction(async (tx) => {
    const created = await tx.collection.create({ data: { ...input, workspaceId: member.workspaceId } });
    await logActivity({ workspaceId: member.workspaceId, userId: member.userId, action: 'COLLECTION_CREATED', metadata: { name: created.name } }, tx);
    return created;
  });
  return NextResponse.json({ collection }, { status: 201 });
});
