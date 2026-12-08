import type { Metadata } from 'next';
import { SocialCard, SocialPlaceholderCard } from '@/components/public/SocialCard';
import { socialPlaceholders } from '@/content/homepagePlaceholders';
import { marketingHub } from '@/content/marketingHub';
import { listPublishedSocialPosts, safeList } from '@/lib/content';
import styles from '../site.module.css';

// Publishing in Admin › Social Media must show up immediately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Social Media — Latest from BAMX' },
  description: 'The latest from BAMX Developments on Instagram and social media.',
  openGraph: { title: 'Social Media — Latest from BAMX', description: 'The latest from BAMX Developments on social media.', type: 'website' },
};

export default async function SocialMediaPage() {
  const { items: posts } = await safeList('social posts', () => listPublishedSocialPosts());
  const { instagram, linkedin, youtube } = marketingHub.social;

  return (
    <>
      <header className={`${styles.libraryHero} ${styles.reveal}`}>
        <p className={styles.eyebrow}>Social media</p>
        <h1>Latest from BAMX</h1>
        <p className={styles.lede}>
          Follow BAMX Developments on{' '}
          <a href={instagram.url} target="_blank" rel="noopener noreferrer">Instagram</a>,{' '}
          <a href={linkedin.url} target="_blank" rel="noopener noreferrer">LinkedIn</a> and{' '}
          <a href={youtube.url} target="_blank" rel="noopener noreferrer">YouTube</a>.
        </p>
      </header>

      <div className={styles.library}>
        <ul className={`${styles.grid} ${styles.socialGrid}`}>
          {posts.length > 0
            ? posts.map((post) => (
                <li key={post.id}>
                  <SocialCard post={post} />
                </li>
              ))
            : socialPlaceholders.map((placeholder) => (
                <li key={placeholder.id}>
                  <SocialPlaceholderCard placeholder={placeholder} profileUrl={instagram.url} handle={instagram.handle} />
                </li>
              ))}
        </ul>
      </div>
    </>
  );
}
