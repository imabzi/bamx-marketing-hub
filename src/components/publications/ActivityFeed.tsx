import Link from 'next/link';
import styles from '@/app/admin/admin.module.css';
import { describeActivity, type ActivityView } from '@/lib/activityText';
import { formatDate, formatDateTime } from '@/lib/domain';

/** Human-readable timeline; optionally grouped by day. */
export function ActivityFeed({ items, groupByDay = false, linkPublications = true }: { items: ActivityView[]; groupByDay?: boolean; linkPublications?: boolean }) {
  if (items.length === 0) return <p className={styles.muted} style={{ padding: '18px 22px' }}>No activity yet.</p>;

  const days = items.map((item) => formatDate(item.createdAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  return (
    <ol className={styles.activityList}>
      {items.flatMap((item, index) => {
        const day = days[index];
        const header =
          groupByDay && (index === 0 || day !== days[index - 1]) ? (
            <li key={`day-${item.id}`} className={styles.activityDay} aria-hidden="true">{day}</li>
          ) : null;
        const text = describeActivity(item);
        return [
          header,
          <li key={item.id} className={styles.activityItem}>
            <span className={styles.activityDot} aria-hidden="true" />
            <div>
              <p className={styles.activityText}>
                {linkPublications && item.publicationId ? <Link href={`/admin/publications/${item.publicationId}`}>{text}</Link> : text}
              </p>
              <time className={styles.activityTime} dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
            </div>
          </li>,
        ];
      })}
    </ol>
  );
}
