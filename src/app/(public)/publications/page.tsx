import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PublicationCard } from '@/components/public/PublicationCard';
import { listPublicCollections, listPublicYears, listPublishedPublications } from '@/lib/publicPublications';
import styles from '../site.module.css';
import { LibrarySearch } from './LibrarySearch';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Publications — BAMX' },
  description: 'BAMX magazines, reports, brochures and digital publications.',
};

type SearchParams = Promise<{ collection?: string; year?: string; q?: string }>;

export default async function PublicationsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const collection = params.collection || undefined;
  const year = params.year && /^\d{4}$/.test(params.year) ? params.year : undefined;
  const q = params.q?.trim().slice(0, 100) || undefined;

  const [publications, collections, years] = await Promise.all([
    listPublishedPublications({ collection, year, q }),
    listPublicCollections(),
    listPublicYears(),
  ]);
  const filtered = Boolean(collection || year || q);
  const chipHref = (slug?: string) => {
    const next = new URLSearchParams();
    if (slug) next.set('collection', slug);
    if (year) next.set('year', year);
    if (q) next.set('q', q);
    return `/publications${next.size ? `?${next}` : ''}`;
  };

  return (
    <>
      <header className={`${styles.libraryHero} ${styles.reveal}`}>
        <p className={styles.eyebrow}>Digital publications</p>
        <h1>Publications</h1>
        <p className={styles.lede}>Magazines, reports and brochures from BAMX — read them right in your browser.</p>
      </header>

      <div className={styles.library}>
        <div className={styles.filters}>
          <nav className={styles.chips} aria-label="Filter by collection">
            <Link className={styles.chip} href={chipHref()} aria-current={!collection ? 'true' : undefined}>All</Link>
            {collections.map((c) => (
              <Link key={c.slug} className={styles.chip} href={chipHref(c.slug)} aria-current={collection === c.slug ? 'true' : undefined}>
                {c.name}
              </Link>
            ))}
          </nav>
          <Suspense fallback={null}>
            <LibrarySearch years={years} />
          </Suspense>
        </div>

        {publications.length > 0 ? (
          <>
            {filtered && <p className={styles.resultNote} aria-live="polite">{publications.length} {publications.length === 1 ? 'publication' : 'publications'}</p>}
            <ul className={styles.grid}>
              {publications.map((publication, index) => (
                <li key={publication.slug}>
                  <PublicationCard publication={publication} priority={index < 8} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className={styles.empty}>
            <h2>{filtered ? 'No publications match' : 'Publications are on their way'}</h2>
            <p>{filtered ? 'Try another collection, year or search term.' : 'New BAMX publications will appear here as soon as they are released.'}</p>
            {filtered && <Link className={styles.viewAll} href="/publications">Show all publications</Link>}
          </div>
        )}
      </div>
    </>
  );
}
