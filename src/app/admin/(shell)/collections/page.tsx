import type { Metadata } from 'next';
import styles from '@/app/admin/admin.module.css';
import { db } from '@/lib/db';
import { fullTitle } from '@/lib/domain';
import { requireMember } from '@/lib/session';
import { CollectionsManager } from './CollectionsManager';

export const metadata: Metadata = { title: 'Collections' };

export default async function CollectionsPage() {
  const member = await requireMember();
  const collections = await db.collection.findMany({
    where: { workspaceId: member.workspaceId },
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { publications: true } },
      publications: {
        where: { status: { not: 'ARCHIVED' }, currentVersion: { coverKey: { not: null } } },
        orderBy: [{ publicationDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        take: 3,
        select: { id: true, title: true, issue: true, currentVersion: { select: { versionNumber: true } } },
      },
    },
  });

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Library</span>
          <h1 className={styles.pageTitle}>Collections</h1>
          <p className={styles.pageLede}>Magazine series and groups — e.g. BAMX Horizon, BAMX Insider, Annual Reports.</p>
        </div>
      </header>
      <CollectionsManager
        canManage={member.permissions['collection.manage']}
        collections={collections.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          count: c._count.publications,
          updatedAt: c.updatedAt.toISOString(),
          covers: c.publications.map((p) => ({ id: p.id, title: fullTitle(p.title, p.issue), url: `/api/publications/${p.id}/file?kind=cover&version=${p.currentVersion?.versionNumber ?? 1}` })),
        }))}
      />
    </>
  );
}
