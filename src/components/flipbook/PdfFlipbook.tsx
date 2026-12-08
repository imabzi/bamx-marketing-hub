'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FlipbookViewer } from './FlipbookViewer';
import { getMaxRenderDimension, openPdfSource, PdfLoadError, type PageSource } from './pdfPageSource';
import { createViewerAnalytics, type ViewerAnalytics } from './viewerAnalytics';
import './flipbook.css';

export interface PdfFlipbookProps {
  documentUrl: string;
  /** Known page box in PDF points (from the database) — avoids scanning every page. */
  pageWidth?: number;
  pageHeight?: number;
  title: string;
  kicker?: ReactNode;
  headerActions?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  backHref?: string;
  backLabel?: string;
  /** Records analytics for this public slug when set. */
  analyticsSlug?: string;
  background?: string;
  accent?: string;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'rendering'; pageCount: number }
  | { status: 'error'; message: string }
  | { status: 'ready'; source: PageSource };

export default function PdfFlipbook({ documentUrl, pageWidth, pageHeight, title, kicker, headerActions, onClose, closeLabel, backHref, backLabel, analyticsSlug, background, accent }: PdfFlipbookProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const analyticsRef = useRef<ViewerAnalytics | null>(null);

  // A different document (or a retry) starts from the loading state again.
  const loadKey = `${documentUrl}|${pageWidth}|${pageHeight}|${attempt}`;
  const [loadedKey, setLoadedKey] = useState(loadKey);
  if (loadKey !== loadedKey) {
    setLoadedKey(loadKey);
    setState({ status: 'loading' });
  }

  useEffect(() => {
    let cancelled = false;
    let opened: PageSource | null = null;
    (async () => {
      const source = await openPdfSource(documentUrl, {
        pageWidth,
        pageHeight,
        maxRenderDimension: getMaxRenderDimension(),
      });
      if (cancelled) return source.destroy();
      opened = source;
      // Show the book only once the cover exists (no blank first frame).
      setState({ status: 'rendering', pageCount: source.pageCount });
      source.request([0, 1, 2]);
      await source.whenRendered(0);
      if (!cancelled) setState({ status: 'ready', source });
    })().catch((error: unknown) => {
      if (cancelled) return;
      console.error('[flipbook] unable to load publication', documentUrl, error);
      setState({ status: 'error', message: error instanceof PdfLoadError ? error.message : 'The first page could not be displayed.' });
    });
    return () => {
      cancelled = true;
      opened?.destroy();
    };
  }, [documentUrl, pageWidth, pageHeight, attempt]);

  useEffect(() => {
    if (!analyticsSlug || state.status !== 'ready') return;
    const analytics = createViewerAnalytics(analyticsSlug);
    analyticsRef.current = analytics;
    analytics.view();
    return () => {
      analytics.dispose();
      analyticsRef.current = null;
    };
  }, [analyticsSlug, state.status]);

  const onVisiblePagesChange = useCallback((pages: number[]) => analyticsRef.current?.pagesVisible(pages), []);
  const onPageTurn = useCallback(() => analyticsRef.current?.pageTurn(), []);

  const style = { ...(background ? { '--viewer-bg': background } : {}), ...(accent ? { '--viewer-accent': accent } : {}) } as CSSProperties;

  if (state.status === 'ready') {
    return (
      <div style={style}>
        <FlipbookViewer
          source={state.source}
          title={title}
          kicker={kicker}
          headerActions={headerActions}
          onClose={onClose}
          closeLabel={closeLabel}
          backHref={backHref}
          backLabel={backLabel}
          onVisiblePagesChange={analyticsSlug ? onVisiblePagesChange : undefined}
          onPageTurn={analyticsSlug ? onPageTurn : undefined}
        />
      </div>
    );
  }

  return (
    <main className="viewer-status" style={style}>
      <div className="viewer-status-panel" role={state.status === 'error' ? 'alert' : 'status'} aria-live="polite">
        <span className="viewer-kicker">{state.status === 'error' ? 'Unable to load this publication' : 'Loading publication…'}</span>
        <h1>{title}</h1>
        {state.status !== 'error' ? (
          <>
            <div className="viewer-progress-track" aria-hidden="true">
              <div className="viewer-progress-fill is-indeterminate" />
            </div>
            <div className="viewer-status-meta">
              <span>{state.status === 'rendering' ? `Rendering page 1 of ${state.pageCount}…` : 'Loading publication…'}</span>
            </div>
          </>
        ) : (
          <>
            <p>{state.message}</p>
            <div className="viewer-status-actions">
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
              {backHref && <Link href={backHref}>{backLabel ?? 'Back'}</Link>}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
