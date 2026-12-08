import type { Metadata } from 'next';
import styles from '@/app/admin/admin.module.css';
import { db } from '@/lib/db';
import { microsoftAuthConfigured } from '@/lib/env';
import { requirePagePermission } from '@/lib/session';
import { MembersManager } from './MembersManager';

export const metadata: Metadata = { title: 'Users & Access' };

export default async function UsersPage() {
  const member = await requirePagePermission('members.manage');
  const members = await db.workspaceMember.findMany({
    where: { workspaceId: member.workspaceId },
    include: { user: { select: { email: true, name: true, lastLoginAt: true } } },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Workspace</span>
          <h1 className={styles.pageTitle}>Users & Access</h1>
          <p className={styles.pageLede}>
            Everyone here shares the same publication library. Add people by their {microsoftAuthConfigured ? 'Microsoft 365' : 'organisation'} e-mail address; they sign in with SSO.
          </p>
        </div>
      </header>
      <MembersManager
        currentMemberId={member.memberId}
        members={members.map((m) => ({
          id: m.id,
          email: m.user.email,
          name: m.user.name,
          role: m.role,
          lastLoginAt: m.user.lastLoginAt?.toISOString() ?? null,
          createdAt: m.createdAt.toISOString(),
        }))}
      />
    </>
  );
}
