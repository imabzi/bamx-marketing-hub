import Script from 'next/script';
import { marketingHub } from '@/content/marketingHub';
import { SiteNav } from './SiteNav';
import { LegacyHashRedirect } from './LegacyHashRedirect';
import styles from './site.module.css';

// Read at request time so one Docker image works for any environment.
const gaId = () => process.env.GA_MEASUREMENT_ID?.trim() || null;

// Rendered per request: publication lists change when the Admin publishes, and
// the GA ID is runtime configuration.
export const dynamic = 'force-dynamic';

/** Public BAMX Marketing Hub chrome (header, footer) — never shows admin UI. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const { contact } = marketingHub;
  const ga = gaId();
  return (
    <div className={styles.site}>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className={styles.noise} aria-hidden="true" />
      <LegacyHashRedirect />
      <SiteNav />

      <main id="main" className={styles.main} tabIndex={-1}>
        {children}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerTop}>
          <div className={styles.footerBrand}><span className={styles.footerMark}>BAMX</span><span>Developments</span></div>
          <div className={styles.footerContact}>
            <div className={styles.contactItem}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.6" /></svg>
              <span>{contact.address[0]}<br />{contact.address[1]}</span>
            </div>
            <a className={styles.contactItem} href={contact.phoneHref}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.5 10 8 7.8 10c1.2 2.7 3.5 4.9 6.2 6.2l2-2.2 4.5 2.8-.8 3.4c-.2.8-1 1.3-1.8 1.3C9.4 21.5 2.5 14.6 2.5 6.1c0-.8.5-1.6 1.3-1.8l3.4-.8Z" /></svg>
              <span>{contact.phone}</span>
            </a>
            <a className={styles.contactItem} href={`mailto:${contact.email}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="1.5" /><path d="m4 7 8 6 8-6" /></svg>
              <span>{contact.email}</span>
            </a>
          </div>
        </div>
        <div className={styles.footerBottom}>
          <p>Official partner resources · For marketing use only</p>
          <p>© {new Date().getFullYear()} BAMX Developments</p>
        </div>
      </footer>

      {ga && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(ga)});`}
          </Script>
        </>
      )}
    </div>
  );
}
