import Link from 'next/link';

// Inline styles: a CSS module here would be preloaded on every page.
export default function NotFound() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 32 }}>
      <div style={{ maxWidth: 520 }}>
        <span style={{ fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--accent-ink)', fontWeight: 700 }}>404</span>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontWeight: 500, fontSize: 'clamp(30px, 5vw, 44px)', lineHeight: 1.1, margin: '10px 0 14px' }}>
          This page isn’t available.
        </h1>
        <p style={{ color: 'var(--muted)', lineHeight: 1.6 }}>The publication may have been unpublished, moved or the link may be mistyped.</p>
        <Link href="/" style={{ display: 'inline-block', marginTop: 20, fontWeight: 600 }}>Browse publications</Link>
      </div>
    </main>
  );
}
