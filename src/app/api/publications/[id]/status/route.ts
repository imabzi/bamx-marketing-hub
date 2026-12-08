import { NextResponse } from 'next/server';
import type { ActivityAction, PublicationStatus } from '@/generated/prisma/enums';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import type { Permission } from '@/lib/permissions';
import { getPublicationOr404 } from '@/lib/publications';
import { apiMember, assertCan } from '@/lib/session';
import { statusActionSchema } from '@/lib/validation';

export const runtime = 'nodejs';

const ACTIONS: Record<'publish' | 'unpublish' | 'archive' | 'restore', { permission: Permission; from: PublicationStatus[]; log: ActivityAction }> = {
  publish: { permission: 'publication.publish', from: ['DRAFT', 'UNPUBLISHED'], log: 'PUBLICATION_PUBLISHED' },
  unpublish: { permission: 'publication.publish', from: ['PUBLISHED'], log: 'PUBLICATION_UNPUBLISHED' },
  archive: { permission: 'publication.archive', from: ['DRAFT', 'PUBLISHED', 'UNPUBLISHED'], log: 'PUBLICATION_ARCHIVED' },
  restore: { permission: 'publication.restore', from: ['ARCHIVED'], log: 'PUBLICATION_RESTORED' },
};

export const POST = route(async (request, { params }) => {
  const { id } = await params;
  const member = await apiMember();
  const { action } = statusActionSchema.parse(await readJson(request));
  const rule = ACTIONS[action];
  assertCan(member, rule.permission);

  const publication = await getPublicationOr404(member.workspaceId, id);
  if (!rule.from.includes(publication.status)) {
    throw new ApiError(409, 'invalid_status', `A ${publication.status.toLowerCase()} publication cannot be ${action === 'restore' ? 'restored' : `${action}ed`}.`);
  }
  if (action === 'publish' && !publication.currentVersionId) {
    throw new ApiError(409, 'no_pdf', 'Upload a PDF before publishing.');
  }

  const now = new Date();
  const data =
    action === 'publish'
      ? { status: 'PUBLISHED' as const, publishedAt: publication.publishedAt ?? now }
      : action === 'unpublish'
        ? { status: 'UNPUBLISHED' as const }
        : action === 'archive'
          ? { status: 'ARCHIVED' as const, archivedAt: now }
          : { status: (publication.publishedAt ? 'UNPUBLISHED' : 'DRAFT') as PublicationStatus, archivedAt: null };

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.publication.update({ where: { id }, data: { ...data, updatedById: member.userId } });
    await logActivity({ workspaceId: member.workspaceId, userId: member.userId, publicationId: id, action: rule.log, metadata: { title: publication.title } }, tx);
    return result;
  });
  return NextResponse.json({ publication: { id, status: updated.status } });
});
