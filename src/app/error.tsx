'use client';

import { useEffect } from 'react';

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 32 }}>
      <div style={{ maxWidth: 520 }}>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontWeight: 500, fontSize: 36, marginBottom: 12 }}>Something went wrong.</h1>
        <p style={{ color: 'var(--muted)', lineHeight: 1.6 }}>Please try again in a moment.{error.digest ? ` Reference: ${error.digest}` : ''}</p>
        <button type="button" onClick={reset} style={{ marginTop: 20, border: 0, background: 'var(--ink)', color: '#fff', padding: '11px 20px', cursor: 'pointer' }}>
          Try again
        </button>
      </div>
    </main>
  );
}
