import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, route } from '@/lib/http';
import { getPublicationOr404 } from '@/lib/publications';
import { apiMember } from '@/lib/session';

export const runtime = 'nodejs';

/**
 * Re-activates an earlier version (ADMIN only). Non-destructive: no version is
 * deleted or renumbered, only `currentVersionId` changes; the URL stays the same.
 */
export const POST = route(async (_request, { params }) => {
  const { id, versionId } = await params;
  const member = await apiMember('version.restore');
  const publication = await getPublicationOr404(member.workspaceId, id);
  const version = await db.publicationVersion.findFirst({ where: { id: versionId, publicationId: id } });
  if (!version) throw new ApiError(404, 'not_found', 'Version not found.');
  if (publication.currentVersionId === version.id) throw new ApiError(409, 'already_current', `Version ${version.versionNumber} is already the current version.`);

  await db.$transaction(async (tx) => {
    await tx.publication.update({ where: { id }, data: { currentVersionId: version.id, updatedById: member.userId } });
    await logActivity(
      {
        workspaceId: member.workspaceId,
        userId: member.userId,
        publicationId: id,
        action: 'VERSION_RESTORED',
        metadata: { title: publication.title, versionNumber: version.versionNumber, previousVersionNumber: publication.currentVersion?.versionNumber ?? null },
      },
      tx,
    );
  });
  return NextResponse.json({ ok: true, versionNumber: version.versionNumber });
});
