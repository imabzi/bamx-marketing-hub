import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { readJson, route } from '@/lib/http';
import { apiMember } from '@/lib/session';
import { settingsSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export const PATCH = route(async (request) => {
  const admin = await apiMember('settings.manage');
  const input = settingsSchema.parse(await readJson(request));
  await db.$transaction(async (tx) => {
    await tx.workspace.update({ where: { id: admin.workspaceId }, data: { ...input, allowedEmailDomains: [...new Set(input.allowedEmailDomains)] } });
    await logActivity({ workspaceId: admin.workspaceId, userId: admin.userId, action: 'SETTINGS_UPDATED' }, tx);
  });
  return NextResponse.json({ ok: true });
});
