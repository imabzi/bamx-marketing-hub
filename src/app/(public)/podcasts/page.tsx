import type { Metadata } from 'next';
import { PodcastCard, PodcastPlaceholderCard } from '@/components/public/PodcastCard';
import { podcastPlaceholders } from '@/content/homepagePlaceholders';
import { marketingHub } from '@/content/marketingHub';
import { listPublishedPodcasts, safeList } from '@/lib/content';
import styles from '../site.module.css';

// Publishing in Admin › Podcasts must show up immediately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Podcasts — Xtalks by BAMX' },
  description: 'Watch Xtalks, the BAMX video podcast series.',
  openGraph: { title: 'Podcasts — Xtalks by BAMX', description: 'Watch Xtalks, the BAMX video podcast.', type: 'website' },
};

export default async function PodcastsPage() {
  const { items: podcasts } = await safeList('podcasts', () => listPublishedPodcasts());
  const { youtube } = marketingHub.social;

  return (
    <>
      <header className={`${styles.libraryHero} ${styles.reveal}`}>
        <p className={styles.eyebrow}>Xtalks</p>
        <h1>BAMX Podcasts</h1>
        <p className={styles.lede}>Video conversations from the BAMX Xtalks series.</p>
      </header>

      <div className={styles.library}>
        {podcasts.length === 0 && (
          <p className={styles.libraryNote} role="status">
            The first Xtalks episodes are coming soon. Meanwhile, visit the{' '}
            <a href={youtube.url} target="_blank" rel="noopener noreferrer">BAMX YouTube channel<span className="visually-hidden"> (opens in a new tab)</span></a>.
          </p>
        )}
        <ul className={`${styles.grid} ${styles.podcastGrid}`}>
          {podcasts.length > 0
            ? podcasts.map((podcast) => (
                <li key={podcast.id} id={podcast.slug}>
                  <PodcastCard podcast={podcast} />
                </li>
              ))
            : podcastPlaceholders.map((placeholder) => (
                <li key={placeholder.id}>
                  <PodcastPlaceholderCard placeholder={placeholder} />
                </li>
              ))}
        </ul>
      </div>
    </>
  );
}
