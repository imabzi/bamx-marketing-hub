'use client';

import { BookOpen, MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { formatDate } from '@/lib/domain';
import type { PublicationCardData } from '@/lib/queries';
import styles from './publications.module.css';
import { usePublicationActions } from './usePublicationActions';

function Cover({ publication }: { publication: PublicationCardData }) {
  return (
    <span className={styles.cover} style={{ aspectRatio: String(publication.aspectRatio) }}>
      {publication.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={publication.coverUrl} alt="" loading="lazy" />
      ) : (
        <span className={styles.coverEmpty}>
          <BookOpen aria-hidden="true" />
          {publication.hasPdf ? 'No preview' : 'No PDF yet'}
        </span>
      )}
    </span>
  );
}

function ActionsMenu({ publication }: { publication: PublicationCardData }) {
  const { items, dialogs } = usePublicationActions(publication);
  return (
    <>
      <Menu
        label={`Actions for ${publication.title}`}
        items={items}
        trigger={(props) => (
          <IconButton label={`Actions for ${publication.title}`} size="sm" {...props}>
            <MoreHorizontal />
          </IconButton>
        )}
      />
      {dialogs}
    </>
  );
}

const views = (count: number) => `${count.toLocaleString('en')} ${count === 1 ? 'view' : 'views'}`;

export function PublicationCard({ publication }: { publication: PublicationCardData }) {
  const href = `/admin/publications/${publication.id}`;
  return (
    <article className={styles.card}>
      <Link href={href} className={styles.coverLink} aria-label={`${publication.title}${publication.issue ? `, ${publication.issue}` : ''}`}>
        <Cover publication={publication} />
      </Link>
      <div className={styles.cardBody}>
        <div className={styles.cardTop}>
          <StatusBadge status={publication.status} />
          <ActionsMenu publication={publication} />
        </div>
        {publication.collectionName && <span className={styles.collection}>{publication.collectionName}</span>}
        <h3 className={styles.cardTitle}>
          <Link href={href}>{publication.title}</Link>
        </h3>
        <p className={styles.cardIssue}>{publication.issue ?? (publication.publicationDate ? formatDate(publication.publicationDate, { month: 'long', year: 'numeric' }) : ' ')}</p>
        <dl className={styles.cardMeta}>
          <div><dt>Pages</dt><dd>{publication.pageCount ?? '—'}</dd></div>
          <div><dt>Views</dt><dd>{publication.viewCount.toLocaleString('en')}</dd></div>
          <div><dt>Updated</dt><dd>{formatDate(publication.updatedAt)}</dd></div>
        </dl>
        <p className={styles.uploader}>Uploaded by {publication.uploaderName ?? 'unknown'}</p>
        <span className="visually-hidden">{views(publication.viewCount)}</span>
      </div>
    </article>
  );
}

export function PublicationRow({ publication }: { publication: PublicationCardData }) {
  const href = `/admin/publications/${publication.id}`;
  return (
    <tr>
      <td>
        <div className={styles.rowTitle}>
          <Link href={href} className={styles.rowCover} tabIndex={-1} aria-hidden="true">
            <Cover publication={publication} />
          </Link>
          <div>
            <Link href={href} className={styles.rowLink}>{publication.title}</Link>
            <div className={styles.rowSub}>{[publication.issue, publication.collectionName].filter(Boolean).join(' · ') || publication.slug}</div>
          </div>
        </div>
      </td>
      <td><StatusBadge status={publication.status} /></td>
      <td>{formatDate(publication.publicationDate)}</td>
      <td className={styles.num}>{publication.pageCount ?? '—'}</td>
      <td className={styles.num}>{publication.viewCount.toLocaleString('en')}</td>
      <td>{publication.uploaderName ?? '—'}</td>
      <td>{formatDate(publication.updatedAt)}</td>
      <td className={styles.rowActions}><ActionsMenu publication={publication} /></td>
    </tr>
  );
}
