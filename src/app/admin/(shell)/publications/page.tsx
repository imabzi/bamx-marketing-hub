import type { Metadata } from 'next';
import { BookOpen, Plus, SearchX } from 'lucide-react';
import { PublicationCard, PublicationRow } from '@/components/publications/PublicationCard';
import pubStyles from '@/components/publications/publications.module.css';
import { ButtonLink } from '@/components/ui/Button';
import { Card, EmptyState, TableWrap } from '@/components/ui/Surface';
import { getLibraryFacets, listPublications, type LibraryFilters } from '@/lib/queries';
import { requireMember } from '@/lib/session';
import styles from '@/app/admin/admin.module.css';
import { LibraryFilterBar } from './LibraryFilterBar';

export const metadata: Metadata = { title: 'Publications' };

const PAGE_SIZE = 48;

type SearchParams = Promise<Record<string, string | undefined>>;

export default async function PublicationsPage({ searchParams }: { searchParams: SearchParams }) {
  const member = await requireMember();
  const params = await searchParams;
  const filters: LibraryFilters = {
    q: params.q,
    status: params.status,
    collection: params.collection,
    year: params.year,
    uploader: params.uploader,
    language: params.language,
    sort: params.sort,
  };
  const page = Math.max(1, Number(params.page) || 1);
  const view = params.view === 'list' ? 'list' : 'grid';
  const [{ items, total }, facets] = await Promise.all([
    listPublications(member.workspaceId, filters, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    getLibraryFacets(member.workspaceId),
  ]);
  const filtered = Boolean(filters.q || filters.status || filters.collection || filters.year || filters.uploader || filters.language);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (target: number) => {
    const next = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));
    next.set('page', String(target));
    return `/admin/publications?${next}`;
  };

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Library</span>
          <h1 className={styles.pageTitle}>Publications</h1>
        </div>
      </header>

      <LibraryFilterBar facets={facets} view={view} />

      <p className={pubStyles.resultCount} aria-live="polite">
        {total === 1 ? '1 publication' : `${total} publications`}
        {filters.status === 'ARCHIVED' || filters.status === 'all' ? '' : ' · archived hidden'}
      </p>

      {items.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={<SearchX />}
            title="No publications match your search"
            text="Try a different term or clear the filters."
            action={<ButtonLink href={`/admin/publications${view === 'list' ? '?view=list' : ''}`}>Clear filters</ButtonLink>}
          />
        ) : (
          <EmptyState
            icon={<BookOpen />}
            title="No publications yet"
            text="Upload your first BAMX publication."
            action={member.permissions['publication.create'] && <ButtonLink href="/admin/publications/new" variant="primary" icon={<Plus aria-hidden="true" />}>New publication</ButtonLink>}
          />
        )
      ) : view === 'grid' ? (
        <div className={pubStyles.grid}>
          {items.map((publication) => (
            <PublicationCard key={publication.id} publication={publication} />
          ))}
        </div>
      ) : (
        <Card>
          <TableWrap label="Publications">
            <thead>
              <tr>
                <th scope="col">Publication</th>
                <th scope="col">Status</th>
                <th scope="col">Date</th>
                <th scope="col" className={pubStyles.num}>Pages</th>
                <th scope="col" className={pubStyles.num}>Views</th>
                <th scope="col">Uploader</th>
                <th scope="col">Updated</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((publication) => (
                <PublicationRow key={publication.id} publication={publication} />
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {pages > 1 && (
        <nav className={styles.pagination} aria-label="Pagination">
          <span>Page {page} of {pages}</span>
          <div className={styles.row}>
            {page > 1 && <ButtonLink href={pageHref(page - 1)} size="sm">Previous</ButtonLink>}
            {page < pages && <ButtonLink href={pageHref(page + 1)} size="sm">Next</ButtonLink>}
          </div>
        </nav>
      )}
    </>
  );
}
