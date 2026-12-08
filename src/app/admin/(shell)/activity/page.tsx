import type { Metadata } from 'next';
import styles from '@/app/admin/admin.module.css';
import { ActivityFeed } from '@/components/publications/ActivityFeed';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Surface';
import { getActivity } from '@/lib/queries';
import { requirePagePermission } from '@/lib/session';

export const metadata: Metadata = { title: 'Activity' };

const PAGE_SIZE = 50;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const member = await requirePagePermission('activity.view');
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { items, total } = await getActivity(member.workspaceId, { take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Workspace</span>
          <h1 className={styles.pageTitle}>Activity</h1>
          <p className={styles.pageLede}>Everything that happened in the shared library — uploads, publishing, replacements, access changes.</p>
        </div>
      </header>
      <Card>
        <ActivityFeed items={items} groupByDay />
      </Card>
      {pages > 1 && (
        <nav className={styles.pagination} aria-label="Pagination">
          <span>Page {page} of {pages} · {total} entries</span>
          <div className={styles.row}>
            {page > 1 && <ButtonLink size="sm" href={`/admin/activity?page=${page - 1}`}>Newer</ButtonLink>}
            {page < pages && <ButtonLink size="sm" href={`/admin/activity?page=${page + 1}`}>Older</ButtonLink>}
          </div>
        </nav>
      )}
    </>
  );
}
