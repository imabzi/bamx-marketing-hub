import type { Metadata } from 'next';
import styles from '@/app/admin/admin.module.css';
import { marketingHub } from '@/content/marketingHub';
import { socialImageUrl } from '@/lib/content';
import { db } from '@/lib/db';
import { requireMember } from '@/lib/session';
import { SocialPostsManager } from './SocialPostsManager';

export const metadata: Metadata = { title: 'Social Media' };

export default async function SocialMediaAdminPage() {
  const member = await requireMember();
  const posts = await db.socialPost.findMany({
    where: { workspaceId: member.workspaceId },
    orderBy: [{ publicationDate: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    include: { updatedBy: { select: { name: true, email: true } } },
  });

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Homepage content</span>
          <h1 className={styles.pageTitle}>Social Media</h1>
          <p className={styles.pageLede}>
            Posts for the “Latest from BAMX” section. Published posts appear on the homepage and on /social-media automatically. Official account:{' '}
            <a href={marketingHub.social.instagram.url} target="_blank" rel="noopener noreferrer">{marketingHub.social.instagram.handle}</a>.
          </p>
        </div>
      </header>
      <SocialPostsManager
        permissions={{ manage: member.permissions['content.manage'], publish: member.permissions['content.publish'], remove: member.permissions['content.delete'] }}
        posts={posts.map((p) => ({
          id: p.id,
          platform: p.platform,
          title: p.title,
          caption: p.caption,
          externalUrl: p.externalUrl,
          publicationDate: p.publicationDate ? p.publicationDate.toISOString().slice(0, 10) : null,
          status: p.status,
          imageUrl: p.imageKey ? socialImageUrl(p.id, p.imageKey) : null,
          updatedAt: p.updatedAt.toISOString(),
          updatedBy: p.updatedBy ? p.updatedBy.name || p.updatedBy.email : null,
        }))}
      />
    </>
  );
}
