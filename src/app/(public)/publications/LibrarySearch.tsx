'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import styles from '../site.module.css';

/** Year filter + debounced search; both live in the URL (shareable, back-button friendly). */
export function LibrarySearch({ years }: { years: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [, startTransition] = useTransition();

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false }));
  };

  useEffect(() => {
    if (query.trim() === (searchParams.get('q') ?? '')) return;
    const timer = window.setTimeout(() => update('q', query.trim()), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <form className={styles.filterControls} role="search" onSubmit={(event) => { event.preventDefault(); update('q', query.trim()); }}>
      <label htmlFor="publication-search" className="visually-hidden">Search publications</label>
      <input
        id="publication-search"
        className={styles.search}
        type="search"
        placeholder="Search publications"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {years.length > 1 && (
        <>
          <label htmlFor="publication-year" className="visually-hidden">Year</label>
          <select id="publication-year" className={styles.yearSelect} value={searchParams.get('year') ?? ''} onChange={(event) => update('year', event.target.value)}>
            <option value="">All years</option>
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </>
      )}
    </form>
  );
}
