'use client';

import { LayoutGrid, List } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import pubStyles from '@/components/publications/publications.module.css';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput, Segmented } from '@/components/ui/SearchInput';
import { languageLabel, STATUS_LABEL, STATUSES } from '@/lib/domain';

interface Facets {
  collections: { id: string; name: string }[];
  uploaders: { id: string; name: string }[];
  languages: string[];
  years: string[];
}

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'views', label: 'Most viewed' },
  { value: 'title', label: 'Alphabetical' },
];

/** Filters live in the URL, so views are shareable and survive reloads. */
export function LibraryFilterBar({ facets, view }: { facets: Facets; view: 'grid' | 'list' }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');

  // Follow the URL when it changes from outside (back/forward, "Clear filters"),
  // but never overwrite what is being typed (e.g. a trailing space mid-phrase).
  const urlQuery = searchParams.get('q') ?? '';
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery);
    if (urlQuery !== query.trim()) setQuery(urlQuery);
  }

  const update = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (!('page' in changes)) params.delete('page');
    startTransition(() => router.replace(`${pathname}${params.size ? `?${params}` : ''}`, { scroll: false }));
  };

  // Debounced live search.
  useEffect(() => {
    const current = searchParams.get('q') ?? '';
    if (query.trim() === current) return;
    const timer = window.setTimeout(() => update({ q: query.trim() || null }), 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const value = (key: string) => searchParams.get(key) ?? '';
  const hasFilters = ['q', 'status', 'collection', 'year', 'uploader', 'language'].some((key) => searchParams.get(key));

  return (
    <div className={pubStyles.filters} aria-busy={pending}>
      <div className={pubStyles.grow}>
        <label htmlFor="library-search" className="visually-hidden">Search publications</label>
        <SearchInput id="library-search" placeholder="Search title, issue, collection, year or slug" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <label className="visually-hidden" htmlFor="filter-status">Status</label>
      <Select id="filter-status" value={value('status')} onChange={(event) => update({ status: event.target.value || null })}>
        <option value="">Active statuses</option>
        {STATUSES.map((status) => (
          <option key={status} value={status}>{STATUS_LABEL[status]}</option>
        ))}
        <option value="all">All, incl. archived</option>
      </Select>
      <label className="visually-hidden" htmlFor="filter-collection">Collection</label>
      <Select id="filter-collection" value={value('collection')} onChange={(event) => update({ collection: event.target.value || null })}>
        <option value="">All collections</option>
        {facets.collections.map((collection) => (
          <option key={collection.id} value={collection.id}>{collection.name}</option>
        ))}
        <option value="none">No collection</option>
      </Select>
      <label className="visually-hidden" htmlFor="filter-year">Year</label>
      <Select id="filter-year" value={value('year')} onChange={(event) => update({ year: event.target.value || null })}>
        <option value="">All years</option>
        {facets.years.map((year) => (
          <option key={year} value={year}>{year}</option>
        ))}
      </Select>
      <label className="visually-hidden" htmlFor="filter-uploader">Uploader</label>
      <Select id="filter-uploader" value={value('uploader')} onChange={(event) => update({ uploader: event.target.value || null })}>
        <option value="">All uploaders</option>
        {facets.uploaders.map((uploader) => (
          <option key={uploader.id} value={uploader.id}>{uploader.name}</option>
        ))}
      </Select>
      {facets.languages.length > 1 && (
        <>
          <label className="visually-hidden" htmlFor="filter-language">Language</label>
          <Select id="filter-language" value={value('language')} onChange={(event) => update({ language: event.target.value || null })}>
            <option value="">All languages</option>
            {facets.languages.map((language) => (
              <option key={language} value={language}>{languageLabel(language)}</option>
            ))}
          </Select>
        </>
      )}
      <label className="visually-hidden" htmlFor="filter-sort">Sort by</label>
      <Select id="filter-sort" value={value('sort') || 'newest'} onChange={(event) => update({ sort: event.target.value === 'newest' ? null : event.target.value })}>
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </Select>
      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={() => { setQuery(''); update({ q: null, status: null, collection: null, year: null, uploader: null, language: null }); }}>
          Clear filters
        </Button>
      )}
      <Segmented
        label="Layout"
        value={view}
        onChange={(next) => update({ view: next === 'grid' ? null : next, page: searchParams.get('page') })}
        options={[
          { value: 'grid', label: 'Grid view', icon: <LayoutGrid /> },
          { value: 'list', label: 'List view', icon: <List /> },
        ]}
      />
    </div>
  );
}
