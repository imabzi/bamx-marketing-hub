import type { ActivityAction } from '@/generated/prisma/enums';
import type { Prisma } from '@/generated/prisma/client';
import { db, type Tx } from './db';

export interface ActivityInput {
  workspaceId: string;
  userId: string | null;
  action: ActivityAction;
  publicationId?: string | null;
  metadata?: Prisma.InputJsonObject;
}

export function logActivity(input: ActivityInput, client: Tx | typeof db = db) {
  return client.activityLog.create({
    data: {
      workspaceId: input.workspaceId,
      userId: input.userId,
      action: input.action,
      publicationId: input.publicationId ?? null,
      metadata: input.metadata,
    },
  });
}
