import Link from 'next/link';
import styles from '@/app/(public)/site.module.css';
import { cardTitle } from '@/lib/domain';
import { publicationDateLabel, type PublicPublicationCard } from '@/lib/publicPublications';

const COVER_BOX = 900;

/** Optimised WebP variants of the stored cover (the full PDF is never loaded for a card). */
export const coverSrcSet = (url: string) => [320, 480, 640, 960].map((w) => `${url}&w=${w} ${w}w`).join(', ');
const COVER_SIZES = '(max-width: 560px) 70vw, (max-width: 840px) 42vw, (max-width: 1200px) 30vw, 330px';

/**
 * Public publication card: the cover is the hero. The whole card links to the
 * flipbook page (/publications/[slug]) — never to the PDF.
 */
export function PublicationCard({ publication, priority = false }: { publication: PublicPublicationCard; priority?: boolean }) {
  const dateLabel = publicationDateLabel(publication);
  const title = cardTitle(publication.title, dateLabel);
  // The collection line is left empty when it would just repeat the title (keeps card rows aligned).
  const collection = publication.collectionName && publication.collectionName.toLowerCase() !== title.toLowerCase() ? publication.collectionName : '';
  // Intrinsic size from the stored aspect ratio prevents layout shift while covers load.
  const width = publication.aspectRatio >= 1 ? COVER_BOX : Math.round(COVER_BOX * publication.aspectRatio);
  const height = publication.aspectRatio >= 1 ? Math.round(COVER_BOX / publication.aspectRatio) : COVER_BOX;

  return (
    <Link href={`/publications/${publication.slug}`} className={styles.pubCard} draggable={false}>
      <span className={styles.pubCover}>
        {publication.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${publication.coverUrl}&w=640`}
            srcSet={coverSrcSet(publication.coverUrl)}
            sizes={COVER_SIZES}
            alt=""
            width={width}
            height={height}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
          />
        ) : (
          <span className={styles.pubCoverEmpty}>{title}</span>
        )}
      </span>
      <span className={styles.pubMeta}>
        <span className={styles.pubCollection}>{collection}</span>
        <span className={styles.pubTitle}>{title}</span>
        {dateLabel && <span className={styles.pubIssue}>{dateLabel}</span>}
        <span className={styles.pubView}>View publication <span aria-hidden="true">→</span></span>
      </span>
    </Link>
  );
}
