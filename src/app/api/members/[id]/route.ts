import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { db } from '@/lib/db';
import { ApiError, readJson, route } from '@/lib/http';
import { apiMember } from '@/lib/session';
import { memberUpdateSchema } from '@/lib/validation';

export const runtime = 'nodejs';

async function getMember(workspaceId: string, id: string) {
  const member = await db.workspaceMember.findFirst({ where: { id, workspaceId }, include: { user: true } });
  if (!member) throw new ApiError(404, 'not_found', 'Member not found.');
  return member;
}

async function assertNotLastAdmin(workspaceId: string, memberId: string) {
  const otherAdmins = await db.workspaceMember.count({ where: { workspaceId, role: 'ADMIN', NOT: { id: memberId } } });
  if (otherAdmins === 0) throw new ApiError(409, 'last_admin', 'The workspace needs at least one admin.');
}

export const PATCH = route(async (request, { params }) => {
  const { id } = await params;
  const admin = await apiMember('members.manage');
  const target = await getMember(admin.workspaceId, id);
  const { role } = memberUpdateSchema.parse(await readJson(request));
  if (role === target.role) return NextResponse.json({ ok: true });
  if (target.role === 'ADMIN') await assertNotLastAdmin(admin.workspaceId, id);
  await db.$transaction(async (tx) => {
    await tx.workspaceMember.update({ where: { id }, data: { role } });
    await logActivity({ workspaceId: admin.workspaceId, userId: admin.userId, action: 'MEMBER_ROLE_CHANGED', metadata: { email: target.user.email, role, previousRole: target.role } }, tx);
  });
  return NextResponse.json({ ok: true });
});

export const DELETE = route(async (_request, { params }) => {
  const { id } = await params;
  const admin = await apiMember('members.manage');
  const target = await getMember(admin.workspaceId, id);
  if (target.role === 'ADMIN') await assertNotLastAdmin(admin.workspaceId, id);
  await db.$transaction(async (tx) => {
    await tx.workspaceMember.delete({ where: { id } });
    await logActivity({ workspaceId: admin.workspaceId, userId: admin.userId, action: 'MEMBER_REMOVED', metadata: { email: target.user.email } }, tx);
  });
  return NextResponse.json({ ok: true });
});
