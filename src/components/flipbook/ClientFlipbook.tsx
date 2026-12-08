'use client';

import dynamic from 'next/dynamic';
import type { PdfFlipbookProps } from './PdfFlipbook';

// page-flip and PDF.js touch `window`/`document` when loaded, so the viewer is
// only ever rendered in the browser.
const PdfFlipbook = dynamic(() => import('./PdfFlipbook'), {
  ssr: false,
  loading: () => <main className="viewer-status" aria-busy="true" />,
});

export function ClientFlipbook(props: PdfFlipbookProps) {
  return <PdfFlipbook {...props} />;
}
