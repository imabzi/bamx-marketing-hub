// Data-access-layer guards. Every admin page and API route goes through these;
// the role always comes from the database, never from the session cookie.
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { authOptions } from './auth';
import { db } from './db';
import type { Role } from './domain';
import { env } from './env';
import { ApiError } from './http';
import { can, permissionsFor, type Permission } from './permissions';

export const getWorkspace = cache(async () => {
  const workspace = await db.workspace.findUnique({ where: { slug: env.workspaceSlug } });
  if (!workspace) throw new Error(`Workspace "${env.workspaceSlug}" does not exist. Run \`npm run db:seed\`.`);
  return workspace;
});

export interface Member {
  memberId: string;
  userId: string;
  workspaceId: string;
  role: Role;
  name: string;
  email: string;
}

/** Signed-in member of the current workspace, or null. Cached per request. */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return null;
  const workspace = await getWorkspace();
  const member = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: workspace.id, userId } },
    include: { user: true },
  });
  if (!member) return null;
  return {
    memberId: member.id,
    userId,
    workspaceId: workspace.id,
    role: member.role,
    name: member.user.name || member.user.email,
    email: member.user.email,
  };
});

/** For pages: redirects to sign-in (or the no-access screen). */
export async function requireMember() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');
  const member = await getCurrentMember();
  if (!member) redirect('/login?error=NoAccess');
  return { ...member, permissions: permissionsFor(member.role) };
}

/** For pages that need a specific permission. */
export async function requirePagePermission(permission: Permission) {
  const member = await requireMember();
  if (!can(member.role, permission)) redirect('/admin/forbidden');
  return member;
}

/** For API routes: throws 401/403 as JSON errors. */
export async function apiMember(permission?: Permission) {
  const member = await getCurrentMember();
  if (!member) throw new ApiError(401, 'unauthorized', 'Please sign in again.');
  if (permission && !can(member.role, permission)) {
    throw new ApiError(403, 'forbidden', 'Your role does not allow this action.');
  }
  return member;
}

export function assertCan(member: Member, permission: Permission) {
  if (!can(member.role, permission)) throw new ApiError(403, 'forbidden', 'Your role does not allow this action.');
}
