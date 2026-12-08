'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { PageFlip, type PageFlipOrientation } from 'page-flip';
import { destroyPageFlip } from './pageFlip';
import type { PageSource } from './pdfPageSource';
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon } from './Icons';
import { PageSlider } from './PageSlider';
import { ViewerToolbar } from './ViewerToolbar';
import './flipbook.css';

interface FlipbookViewerProps {
  source: PageSource;
  title: string;
  /** Small line above the title (brand, issue…). */
  kicker?: ReactNode;
  /** Extra controls placed before the toolbar (download, share…). */
  headerActions?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  /** Subtle back link shown before the title (e.g. to the publications library). */
  backHref?: string;
  backLabel?: string;
  /** 1-based page numbers currently visible (for analytics). */
  onVisiblePagesChange?: (pages: number[]) => void;
  onPageTurn?: () => void;
}

// Phones (portrait or landscape) and narrow windows read one page at a time.
const SINGLE_PAGE_QUERY = '(max-width: 768px), (pointer: coarse) and (max-height: 540px)';
// page-flip shows a single page when its block is narrower than 2 × minWidth.
// The block is sized exactly by React, so minWidth only selects the mode.
const FORCE_SINGLE_MIN_WIDTH = 100_000;
// Pages rendered ahead of / behind the visible spread.
const PREFETCH_AHEAD = 4;
const PREFETCH_BEHIND = 2;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const pad = (value: number) => String(value).padStart(2, '0');

const subscribeToQuery = (query: string) => (onChange: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};
const subscribeSinglePage = subscribeToQuery(SINGLE_PAGE_QUERY);
const getSinglePage = () => window.matchMedia(SINGLE_PAGE_QUERY).matches;
const getSinglePageOnServer = () => false;

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const createPageElements = (pageCount: number) =>
  Array.from({ length: pageCount }, (_, index) => {
    const page = document.createElement('div');
    page.className = 'flipbook-page is-loading';
    if (index === 0) page.dataset.density = 'hard';
    const image = document.createElement('img');
    image.alt = `Page ${index + 1}`;
    image.draggable = false;
    image.decoding = 'async';
    page.appendChild(image);
    return page;
  });

export function FlipbookViewer({ source, title, kicker, headerActions, onClose, closeLabel = 'Close', backHref, backLabel = 'Back', onVisiblePagesChange, onPageTurn }: FlipbookViewerProps) {
  const viewerRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const bookHostRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);
  const pageElementsRef = useRef<HTMLElement[]>([]);
  const currentPageRef = useRef(0);
  const onPageTurnRef = useRef(onPageTurn);
  const [currentPage, setCurrentPage] = useState(0);
  const [orientation, setOrientation] = useState<PageFlipOrientation>('landscape');
  const [zoom, setZoom] = useState(1);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const singlePage = useSyncExternalStore(subscribeSinglePage, getSinglePage, getSinglePageOnServer);

  const pageCount = source.pageCount;
  const safeRatio = Number.isFinite(source.aspectRatio) && source.aspectRatio > 0 ? source.aspectRatio : 0.707;
  const hasStage = stage.width > 0 && stage.height > 0;

  useEffect(() => {
    onPageTurnRef.current = onPageTurn;
  }, [onPageTurn]);

  // Track the space available for the book (viewport content box).
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => {
      const style = getComputedStyle(viewport);
      const width = Math.floor(viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
      const height = Math.floor(viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
      setStage((previous) => (previous.width === width && previous.height === height ? previous : { width, height }));
    };
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(viewport);
    return () => resizeObserver.disconnect();
  }, []);

  // Largest book that fits the stage at the real PDF aspect ratio, then zoomed.
  // Zoom resizes the book (rather than CSS-scaling it) so page-flip's pointer
  // math stays correct and the page images stay sharp.
  const bookSize = useMemo(() => {
    if (!hasStage) return null;
    const pagesAcross = singlePage ? 1 : 2;
    const fitHeight = Math.min(stage.height, stage.width / (safeRatio * pagesAcross));
    const pageWidth = Math.max(40, Math.floor(fitHeight * zoom * safeRatio));
    return { width: pageWidth * pagesAcross, height: Math.round(pageWidth / safeRatio) };
  }, [hasStage, stage.width, stage.height, safeRatio, singlePage, zoom]);

  useEffect(() => {
    const host = bookHostRef.current;
    if (!host || !hasStage || pageCount === 0) return;

    // page-flip's destroy() removes the element it was given, so it gets its own
    // element rather than the React-owned host.
    const bookElement = document.createElement('div');
    bookElement.className = 'flipbook';
    host.appendChild(bookElement);

    const pages = createPageElements(pageCount);
    pageElementsRef.current = pages;
    const unsubscribe = source.subscribe((index, url) => {
      const page = pages[index];
      const image = page?.querySelector('img');
      if (!page || !image) return;
      if (url) image.src = url;
      else image.removeAttribute('src');
      page.classList.toggle('is-loading', !url);
    });

    const baseHeight = 1000;
    const pageFlip = new PageFlip(bookElement, {
      width: baseHeight * safeRatio,
      height: baseHeight,
      size: 'stretch',
      minWidth: singlePage ? FORCE_SINGLE_MIN_WIDTH : 1,
      maxWidth: FORCE_SINGLE_MIN_WIDTH * 2,
      minHeight: 1,
      maxHeight: FORCE_SINGLE_MIN_WIDTH * 2,
      autoSize: false,
      drawShadow: true,
      flippingTime: 720,
      usePortrait: true,
      startPage: clamp(currentPageRef.current, 0, pageCount - 1),
      maxShadowOpacity: 0.34,
      showCover: true,
      mobileScrollSupport: true,
      swipeDistance: 24,
      useMouseEvents: true,
      showPageCorners: true,
      disableFlipByClick: false,
    });

    let disposed = false;
    const syncPage = (page: number) => {
      if (disposed) return;
      if (page !== currentPageRef.current) onPageTurnRef.current?.();
      currentPageRef.current = page;
      setCurrentPage(page);
    };
    pageFlip.on('flip', (event) => syncPage(event.data));
    pageFlip.on('changeOrientation', (event) => {
      if (!disposed) setOrientation(event.data);
    });
    pageFlip.on('init', (event) => {
      if (disposed) return;
      currentPageRef.current = event.data.page;
      setCurrentPage(event.data.page);
      setOrientation(event.data.mode);
    });
    pageFlip.loadFromHTML(pages);
    // loadFromHTML sets inline min sizes from the settings; the host already has an exact size.
    bookElement.style.minWidth = '';
    bookElement.style.minHeight = '';
    flipRef.current = pageFlip;
    setOrientation(pageFlip.getOrientation());

    return () => {
      disposed = true;
      unsubscribe();
      flipRef.current = null;
      destroyPageFlip(pageFlip);
    };
  }, [source, pageCount, safeRatio, singlePage, hasStage]);

  // Re-layout the book whenever its box changes (resize, zoom, fullscreen).
  useLayoutEffect(() => {
    flipRef.current?.update();
  }, [bookSize]);

  const isSpread = orientation === 'landscape' && currentPage > 0 && currentPage < pageCount - 1;
  const lastVisiblePage = isSpread ? currentPage + 1 : currentPage;

  // Render the visible pages first, then the ones the reader is likely to need next.
  useEffect(() => {
    const visible = isSpread ? [currentPage, currentPage + 1] : [currentPage];
    const ahead = Array.from({ length: PREFETCH_AHEAD }, (_, i) => lastVisiblePage + 1 + i);
    const behind = Array.from({ length: PREFETCH_BEHIND }, (_, i) => currentPage - 1 - i);
    source.request([...visible, ...ahead, ...behind]);
    onVisiblePagesChange?.(visible.map((index) => index + 1));
  }, [source, currentPage, isSpread, lastVisiblePage, onVisiblePagesChange]);

  const goNext = useCallback(() => flipRef.current?.flipNext('bottom'), []);
  const goPrev = useCallback(() => flipRef.current?.flipPrev('bottom'), []);
  const goTo = useCallback(
    (page: number) => {
      flipRef.current?.flip(clamp(page, 0, pageCount - 1), 'bottom');
    },
    [pageCount],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev]);

  const pageLabel = useMemo(() => {
    if (!isSpread) return `${pad(currentPage + 1)} / ${pad(pageCount)}`;
    return `${pad(currentPage + 1)}–${pad(lastVisiblePage + 1)} / ${pad(pageCount)}`;
  }, [currentPage, isSpread, lastVisiblePage, pageCount]);

  const fullscreen = async () => {
    const element = viewerRef.current as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
    if (!element) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (doc.webkitFullscreenElement) await doc.webkitExitFullscreen?.();
      else if (element.requestFullscreen) await element.requestFullscreen();
      else await element.webkitRequestFullscreen?.();
    } catch {
      /* fullscreen denied or unsupported (e.g. iPhone Safari) */
    }
  };

  return (
    <main ref={viewerRef} className="viewer-shell">
      <header className="viewer-header">
        <div className="viewer-heading">
          {backHref && (
            <Link className="viewer-back" href={backHref} aria-label={backLabel}>
              <ArrowLeftIcon /><span>{backLabel}</span>
            </Link>
          )}
          <div className="viewer-heading-text">
            <span className="viewer-kicker">{kicker ?? 'Publication'}</span>
            <h1 className="viewer-title" title={title}>{title}</h1>
          </div>
        </div>
        <div className="viewer-header-actions">
          {headerActions}
          <ViewerToolbar
            zoom={zoom}
            onZoomIn={() => setZoom((value) => clamp(Number((value + 0.1).toFixed(2)), 0.7, 1.5))}
            onZoomOut={() => setZoom((value) => clamp(Number((value - 0.1).toFixed(2)), 0.7, 1.5))}
            onReset={() => setZoom(1)}
            onFullscreen={fullscreen}
          />
          {onClose && (
            <button className="icon-button viewer-close" type="button" onClick={onClose} title={closeLabel} aria-label={closeLabel}>
              <CloseIcon />
            </button>
          )}
        </div>
      </header>

      <section className="book-stage" aria-label="Publication pages">
        <button className="nav-button nav-prev" type="button" onClick={goPrev} disabled={currentPage <= 0} aria-label="Previous page"><ArrowLeftIcon /></button>
        <div ref={viewportRef} className="book-viewport">
          <div
            ref={bookHostRef}
            className="book-host"
            style={bookSize ? { width: bookSize.width, height: bookSize.height } : undefined}
          />
        </div>
        <button className="nav-button nav-next" type="button" onClick={goNext} disabled={lastVisiblePage >= pageCount - 1} aria-label="Next page"><ArrowRightIcon /></button>
      </section>

      <footer className="viewer-footer">
        <PageSlider page={currentPage} pageCount={pageCount} label={pageLabel} onChange={goTo} />
        <div className="viewer-hint">Drag a page corner, swipe, use ← →, or scrub the slider.</div>
      </footer>
    </main>
  );
}
