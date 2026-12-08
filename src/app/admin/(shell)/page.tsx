import { BookOpen, Plus } from 'lucide-react';
import Link from 'next/link';
import { ActivityFeed } from '@/components/publications/ActivityFeed';
import { PublicationCard } from '@/components/publications/PublicationCard';
import pubStyles from '@/components/publications/publications.module.css';
import { ButtonLink } from '@/components/ui/Button';
import { Card, CardHeader, EmptyState } from '@/components/ui/Surface';
import { getActivity, getDashboardStats, listPublications } from '@/lib/queries';
import { getAnalyticsSummary } from '@/lib/analytics';
import { requireMember } from '@/lib/session';
import styles from '@/app/admin/admin.module.css';

export default async function DashboardPage() {
  const member = await requireMember();
  const [stats, recent, activity, analytics] = await Promise.all([
    getDashboardStats(member.workspaceId),
    listPublications(member.workspaceId, { sort: 'updated' }, 8),
    member.permissions['activity.view'] ? getActivity(member.workspaceId, { take: 8 }) : Promise.resolve(null),
    getAnalyticsSummary(member.workspaceId),
  ]);
  const firstName = member.name.split(/[\s@]/)[0];

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Dashboard</span>
          <h1 className={styles.pageTitle}>Welcome back, {firstName}</h1>
          <p className={styles.pageLede}>The shared BAMX publication library.</p>
        </div>
      </header>

      <section aria-label="Key figures" className={styles.kpis}>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Total publications</span>
          <strong className={styles.kpiValue}>{stats.total}</strong>
          <span className={styles.kpiNote}>{stats.archived ? `+ ${stats.archived} archived` : 'Excluding archived'}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Published</span>
          <strong className={styles.kpiValue}>{stats.published}</strong>
          <span className={styles.kpiNote}>Live on public links</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Drafts</span>
          <strong className={styles.kpiValue}>{stats.drafts}</strong>
          <span className={styles.kpiNote}>Not yet published</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Total views</span>
          <strong className={styles.kpiValue}>{stats.views.toLocaleString('en')}</strong>
          <span className={styles.kpiNote}>{analytics.sessions.toLocaleString('en')} reader sessions</span>
        </div>
      </section>

      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>Recent publications</h2>
        {recent.total > 0 && <Link href="/admin/publications" className={styles.textLink}>View all {recent.total} →</Link>}
      </div>

      {recent.items.length === 0 ? (
        <EmptyState
          icon={<BookOpen />}
          title="No publications yet"
          text="Upload your first BAMX publication. It stays a private draft until you publish it."
          action={member.permissions['publication.create'] && <ButtonLink href="/admin/publications/new" variant="primary" icon={<Plus aria-hidden="true" />}>New publication</ButtonLink>}
        />
      ) : (
        <div className={activity ? styles.split : undefined}>
          <div className={pubStyles.grid}>
            {recent.items.map((publication) => (
              <PublicationCard key={publication.id} publication={publication} />
            ))}
          </div>
          {activity && (
            <Card aria-labelledby="recent-activity">
              <CardHeader title="Recent activity" titleId="recent-activity" actions={<Link href="/admin/activity" className={styles.textLink}>All activity</Link>} />
              <ActivityFeed items={activity.items} />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
