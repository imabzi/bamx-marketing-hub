import { NextResponse } from 'next/server';
import { z } from 'zod';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { assertCollectionInWorkspace, assertSlugAvailable, getPublicationOr404 } from '@/lib/publications';
import { apiMember } from '@/lib/session';
import { storage, storageKeys } from '@/lib/storage';
import { updatePublicationSchema } from '@/lib/validation';

export const runtime = 'nodejs';

const FIELD_LABELS: Record<string, string> = {
  title: 'title',
  subtitle: 'subtitle',
  issue: 'issue',
  description: 'description',
  collectionId: 'collection',
  publicationDate: 'publication date',
  language: 'language',
  slug: 'URL slug',
  allowDownload: 'download permission',
  listed: 'directory listing',
};

const same = (a: unknown, b: unknown) => (a instanceof Date || b instanceof Date ? String(a && new Date(a as Date).toISOString()) === String(b && new Date(b as Date).toISOString()) : a === b);

export const PATCH = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('publication.edit');
  const publication = await getPublicationOr404(member.workspaceId, id);
  const input = updatePublicationSchema.parse(await readJson(request));

  if (input.slug && input.slug !== publication.slug) await assertSlugAvailable(member.workspaceId, input.slug, id);
  if (input.collectionId !== undefined) await assertCollectionInWorkspace(member.workspaceId, input.collectionId);

  const changed = (Object.keys(input) as (keyof typeof input)[]).filter((key) => input[key] !== undefined && !same(input[key], publication[key]));
  if (changed.length === 0) return NextResponse.json({ publication: { id, slug: publication.slug }, changed: [] });

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.publication.update({ where: { id }, data: { ...input, updatedById: member.userId } });
    await logActivity(
      {
        workspaceId: member.workspaceId,
        userId: member.userId,
        publicationId: id,
        action: 'METADATA_UPDATED',
        metadata: {
          title: result.title,
          fields: changed.map((key) => FIELD_LABELS[key] ?? key),
          ...(changed.includes('slug') ? { previousSlug: publication.slug, slug: result.slug } : {}),
        },
      },
      tx,
    );
    return result;
  });
  return NextResponse.json({ publication: { id: updated.id, slug: updated.slug }, changed });
});

const deleteSchema = z.object({ confirm: z.literal('DELETE') });

/** Permanent delete (ADMIN only, typed confirmation). Removes all versions from storage. */
export const DELETE = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember('publication.delete');
  const publication = await getPublicationOr404(member.workspaceId, id);
  if (!deleteSchema.safeParse(await readJson(request)).success) {
    throw new ApiError(400, 'confirmation_required', 'Type DELETE to confirm permanent deletion.');
  }

  await db.$transaction(async (tx) => {
    await tx.publication.update({ where: { id }, data: { currentVersionId: null } });
    await tx.publication.delete({ where: { id } });
    await logActivity(
      { workspaceId: member.workspaceId, userId: member.userId, action: 'PUBLICATION_DELETED', metadata: { title: publication.title, slug: publication.slug } },
      tx,
    );
  });
  await storage.deletePrefix(storageKeys.publication(member.workspaceId, id)).catch((error) => {
    console.error('[delete] storage cleanup failed; objects may remain under', storageKeys.publication(member.workspaceId, id), error);
  });
  return NextResponse.json({ ok: true });
});
