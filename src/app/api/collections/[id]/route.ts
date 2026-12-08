import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { apiMember } from '@/lib/session';
import { collectionSchema } from '@/lib/validation';

export const runtime = 'nodejs';

async function getCollection(workspaceId: string, id: string) {
  const collection = await db.collection.findFirst({ where: { id, workspaceId } });
  if (!collection) throw new ApiError(404, 'not_found', 'Collection not found.');
  return collection;
}

export const PATCH = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('collection.manage');
  await getCollection(member.workspaceId, id);
  const input = collectionSchema.parse(await readJson(request));
  const clash = await db.collection.findFirst({ where: { workspaceId: member.workspaceId, slug: input.slug, NOT: { id } } });
  if (clash) throw new ApiError(409, 'slug_taken', 'A collection with this slug already exists.');
  const collection = await db.$transaction(async (tx) => {
    const updated = await tx.collection.update({ where: { id }, data: input });
    await logActivity({ workspaceId: member.workspaceId, userId: member.userId, action: 'COLLECTION_UPDATED', metadata: { name: updated.name } }, tx);
    return updated;
  });
  return NextResponse.json({ collection });
});

/** Publications in the collection are kept; they simply lose the collection. */
export const DELETE = route(async (_request, { params }) => {
  const { id } = await params;
  const member = await apiMember('collection.manage');
  const collection = await getCollection(member.workspaceId, id);
  await db.$transaction(async (tx) => {
    await tx.collection.delete({ where: { id } });
    await logActivity({ workspaceId: member.workspaceId, userId: member.userId, action: 'COLLECTION_DELETED', metadata: { name: collection.name } }, tx);
  });
  return NextResponse.json({ ok: true });
});
