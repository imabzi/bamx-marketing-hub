import type { Metadata } from 'next';
import styles from '@/app/admin/admin.module.css';
import { podcastThumbnailUrl } from '@/lib/content';
import { db } from '@/lib/db';
import { requireMember } from '@/lib/session';
import { PodcastsManager } from './PodcastsManager';

export const metadata: Metadata = { title: 'Podcasts' };

export default async function PodcastsPage() {
  const member = await requireMember();
  const podcasts = await db.podcast.findMany({
    where: { workspaceId: member.workspaceId },
    orderBy: [{ publicationDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    include: { updatedBy: { select: { name: true, email: true } } },
  });

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Homepage content</span>
          <h1 className={styles.pageTitle}>Podcasts</h1>
          <p className={styles.pageLede}>Xtalks video episodes. Published episodes appear on the homepage and on /podcasts automatically.</p>
        </div>
      </header>
      <PodcastsManager
        permissions={{ manage: member.permissions['content.manage'], publish: member.permissions['content.publish'], remove: member.permissions['content.delete'] }}
        podcasts={podcasts.map((p) => ({
          id: p.id,
          title: p.title,
          slug: p.slug,
          subtitle: p.subtitle,
          guest: p.guest,
          description: p.description,
          youtubeUrl: p.youtubeUrl,
          publicationDate: p.publicationDate ? p.publicationDate.toISOString().slice(0, 10) : null,
          status: p.status,
          thumbnailUrl: p.thumbnailKey ? podcastThumbnailUrl(p.id, p.thumbnailKey) : null,
          updatedAt: p.updatedAt.toISOString(),
          updatedBy: p.updatedBy ? p.updatedBy.name || p.updatedBy.email : null,
        }))}
      />
    </>
  );
}
