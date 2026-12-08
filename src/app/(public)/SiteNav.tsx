'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LOGO, RENDER_QUALITY } from '@/content/images';
import { marketingHub } from '@/content/marketingHub';
import styles from './site.module.css';

export function SiteNav() {
  const pathname = usePathname();
  const inPublications = pathname.startsWith('/publications');
  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="BAMX Marketing Hub home">
        <Image src={LOGO.src} alt="BAMX" width={104} height={25} quality={RENDER_QUALITY} preload />
      </Link>
      <nav className={styles.nav} aria-label="Main">
        <Link className={styles.navLink} href="/publications" aria-current={inPublications ? 'page' : undefined}>Publications</Link>
        <Link className={styles.navLink} href="/podcasts" aria-current={pathname.startsWith('/podcasts') ? 'page' : undefined}>Podcasts</Link>
        <Link className={`${styles.navLink} ${styles.navSecondary}`} href="/social-media" aria-current={pathname.startsWith('/social-media') ? 'page' : undefined}>Social</Link>
        <a className={`${styles.navLink} ${styles.navExternal}`} href={marketingHub.companySite.url} target="_blank" rel="noopener">
          {marketingHub.companySite.label}<span aria-hidden="true">↗</span>
        </a>
      </nav>
    </header>
  );
}
