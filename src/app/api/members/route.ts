import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { apiMember } from '@/lib/session';
import { memberCreateSchema } from '@/lib/validation';

export const runtime = 'nodejs';

/** Pre-provisions a member by e-mail; they sign in with SSO using that address. */
export const POST = route(async (request) => {
  const admin = await apiMember('members.manage');
  const input = memberCreateSchema.parse(await readJson(request));
  const user = await db.user.upsert({
    where: { email: input.email },
    update: input.name ? { name: input.name } : {},
    create: { email: input.email, name: input.name },
  });
  const existing = await db.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: admin.workspaceId, userId: user.id } } });
  if (existing) throw new ApiError(409, 'already_member', 'This person is already a member of the workspace.');
  const member = await db.$transaction(async (tx) => {
    const created = await tx.workspaceMember.create({ data: { workspaceId: admin.workspaceId, userId: user.id, role: input.role } });
    await logActivity({ workspaceId: admin.workspaceId, userId: admin.userId, action: 'MEMBER_ADDED', metadata: { email: input.email, role: input.role } }, tx);
    return created;
  });
  return NextResponse.json({ member: { id: member.id } }, { status: 201 });
});
