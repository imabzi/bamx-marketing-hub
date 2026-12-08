// Turns a PDF (by URL) into page images for the flipbook, rendered on demand.
// Pages near the reader are rendered first; far-away pages are released (LRU),
// so long publications neither block the UI nor exhaust memory.
//
// The viewer only depends on the PageSource interface, so a future version can
// serve pre-rendered page images and keep the original PDF fully private.
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';

export interface PageSource {
  readonly pageCount: number;
  /** Width / height of the common page box (every page fits without distortion). */
  readonly aspectRatio: number;
  /** Render these pages (0-based) in this order of priority. */
  request(indexes: number[]): void;
  /** Resolves when the page is rendered (rejects if it cannot be). */
  whenRendered(index: number): Promise<void>;
  /** Called with an image URL when a page is ready, or null when it was released. */
  subscribe(listener: (index: number, url: string | null) => void): () => void;
  destroy(): void;
}

// Served from public/pdfjs (copied from the installed pdfjs-dist on npm install).
const PDFJS_BASE = '/pdfjs/';
const MAX_CACHED_PAGES = 24;
// Byte-range size used to load PDFs progressively (only needed parts are fetched).
const RANGE_CHUNK = 512 * 1024;
const RANGE_RETRIES = 3;

export interface OpenOptions {
  /** Largest page box in PDF points, if already known (skips scanning every page). */
  pageWidth?: number;
  pageHeight?: number;
  maxRenderDimension: number;
}

export class PdfLoadError extends Error {}

interface RangeResult {
  status: number;
  data: Uint8Array;
  total: number | null;
}

/**
 * Fetches a byte range of the viewer's PDF endpoint. The total size comes from
 * Content-Range (Next.js strips Content-Length from route-handler responses,
 * which would otherwise stop PDF.js from using range requests at all).
 * `cache: 'no-store'` avoids Chrome cache-entry races on large files.
 */
async function fetchRange(url: string, start: number, endInclusive: number, signal: AbortSignal): Promise<RangeResult> {
  const response = await fetch(url, { headers: { Range: `bytes=${start}-${endInclusive}` }, cache: 'no-store', credentials: 'same-origin', signal });
  if (response.status === 404) throw new PdfLoadError('This publication is not available.');
  if (response.status === 401 || response.status === 403) throw new PdfLoadError('You are not allowed to view this publication. Please sign in again.');
  if (!response.ok) throw new PdfLoadError(`The server could not deliver the publication (HTTP ${response.status}).`);
  const total = Number(/\/(\d+)\s*$/.exec(response.headers.get('content-range') ?? '')?.[1]);
  return { status: response.status, data: new Uint8Array(await response.arrayBuffer()), total: Number.isFinite(total) ? total : null };
}

async function fetchRangeWithRetry(url: string, start: number, endInclusive: number, signal: AbortSignal) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetchRange(url, start, endInclusive, signal);
    } catch (error) {
      if (signal.aborted || error instanceof PdfLoadError || attempt >= RANGE_RETRIES) throw error;
      await new Promise((resolve) => window.setTimeout(resolve, 400 * attempt));
    }
  }
}

/**
 * Opens a PDF from one of the app's viewer endpoints
 * (/api/publications/[id]/pdf or /api/public/p/[slug]/pdf).
 */
export async function openPdfSource(url: string, options: OpenOptions): Promise<PageSource> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}pdf.worker.min.mjs`;
  const assets = new URL(PDFJS_BASE, window.location.href).href;
  const controller = new AbortController();

  let first: RangeResult;
  try {
    first = await fetchRangeWithRetry(url, 0, RANGE_CHUNK - 1, controller.signal);
  } catch (error) {
    if (error instanceof PdfLoadError) throw error;
    console.error('[flipbook] could not fetch the publication', error);
    throw new PdfLoadError('The publication could not be loaded. Please check your connection and try again.');
  }

  const common = {
    cMapUrl: `${assets}cmaps/`,
    iccUrl: `${assets}iccs/`,
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
  };

  let task: PDFDocumentLoadingTask;
  const total = first.total;
  if (first.status === 200 || total === null || total <= first.data.byteLength) {
    // Server ignored the range (or the file fits in one chunk): we have the whole file.
    task = pdfjs.getDocument({ ...common, data: first.data });
  } else {
    const rangeTransport = new pdfjs.PDFDataRangeTransport(total, first.data);
    rangeTransport.requestDataRange = (begin: number, end: number) => {
      fetchRangeWithRetry(url, begin, end - 1, controller.signal)
        .then((result) => rangeTransport.onDataRange(begin, result.data))
        .catch((error) => {
          if (!controller.signal.aborted) console.error(`[flipbook] bytes ${begin}-${end} failed to load`, error);
        });
    };
    task = pdfjs.getDocument({ ...common, range: rangeTransport, rangeChunkSize: RANGE_CHUNK, disableAutoFetch: true, disableStream: true });
  }

  let document: PDFDocumentProxy;
  try {
    document = await task.promise;
  } catch (error) {
    controller.abort();
    await task.destroy().catch(() => undefined);
    if (error instanceof pdfjs.PasswordException) throw new PdfLoadError('This PDF is password-protected.');
    console.error('[flipbook] PDF.js could not open the publication', error);
    throw new PdfLoadError('This publication could not be opened. The PDF may be damaged.');
  }

  let boxWidth = options.pageWidth ?? 0;
  let boxHeight = options.pageHeight ?? 0;
  if (!(boxWidth > 0 && boxHeight > 0)) {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const viewport = (await document.getPage(pageNumber)).getViewport({ scale: 1 });
      boxWidth = Math.max(boxWidth, viewport.width);
      boxHeight = Math.max(boxHeight, viewport.height);
    }
  }

  return new PdfPageSource(task, document, boxWidth, boxHeight, options.maxRenderDimension, controller);
}

class PdfPageSource implements PageSource {
  readonly pageCount: number;
  readonly aspectRatio: number;
  private readonly canvasWidth: number;
  private readonly canvasHeight: number;
  private readonly scale: number;
  private readonly cache = new Map<number, string>(); // insertion order = LRU order
  private readonly listeners = new Set<(index: number, url: string | null) => void>();
  private queue: number[] = [];
  private wanted = new Set<number>();
  private rendering: number | null = null;
  private destroyed = false;
  private readonly waiters = new Map<number, { resolve: () => void; reject: (error: unknown) => void }[]>();

  constructor(
    private readonly task: PDFDocumentLoadingTask,
    private readonly document: PDFDocumentProxy,
    boxWidth: number,
    boxHeight: number,
    maxRenderDimension: number,
    private readonly network: AbortController,
  ) {
    this.pageCount = document.numPages;
    this.scale = Math.min(maxRenderDimension / Math.max(boxWidth, boxHeight), 3);
    this.canvasWidth = Math.max(1, Math.round(boxWidth * this.scale));
    this.canvasHeight = Math.max(1, Math.round(boxHeight * this.scale));
    this.aspectRatio = this.canvasWidth / this.canvasHeight;
  }

  subscribe(listener: (index: number, url: string | null) => void) {
    this.listeners.add(listener);
    for (const [index, url] of this.cache) listener(index, url);
    return () => this.listeners.delete(listener);
  }

  whenRendered(index: number) {
    if (this.cache.has(index)) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const list = this.waiters.get(index) ?? [];
      list.push({ resolve, reject });
      this.waiters.set(index, list);
    });
  }

  private settle(index: number, error?: unknown) {
    const list = this.waiters.get(index);
    if (!list) return;
    this.waiters.delete(index);
    list.forEach((waiter) => (error === undefined ? waiter.resolve() : waiter.reject(error)));
  }

  request(indexes: number[]) {
    const valid = indexes.filter((index) => index >= 0 && index < this.pageCount);
    this.wanted = new Set(valid);
    for (const index of valid) {
      const url = this.cache.get(index);
      if (url) {
        // Refresh LRU position.
        this.cache.delete(index);
        this.cache.set(index, url);
      }
    }
    this.queue = valid.filter((index) => !this.cache.has(index) && index !== this.rendering);
    void this.pump();
  }

  private async pump() {
    if (this.rendering !== null || this.destroyed) return;
    const index = this.queue.shift();
    if (index === undefined) return;
    this.rendering = index;
    try {
      const url = await this.render(index);
      if (this.destroyed) {
        URL.revokeObjectURL(url);
        return;
      }
      this.cache.set(index, url);
      this.listeners.forEach((listener) => listener(index, url));
      this.settle(index);
      this.evict();
    } catch (error) {
      if (!this.destroyed) {
        console.error(`[flipbook] page ${index + 1} failed to render`, error);
        this.settle(index, error);
      }
    } finally {
      this.rendering = null;
      if (!this.destroyed) void this.pump();
    }
  }

  private evict() {
    for (const [index, url] of this.cache) {
      if (this.cache.size <= MAX_CACHED_PAGES) break;
      if (this.wanted.has(index)) continue;
      this.cache.delete(index);
      URL.revokeObjectURL(url);
      this.listeners.forEach((listener) => listener(index, null));
    }
  }

  private async render(index: number) {
    const page = await this.document.getPage(index + 1);
    const base = page.getViewport({ scale: 1 });
    // Fit each page into the common box at the shared scale (mixed sizes stay centred, never stretched).
    const scale = Math.min(this.canvasWidth / base.width, this.canvasHeight / base.height);
    const viewport = page.getViewport({ scale });

    const pageCanvas = window.document.createElement('canvas');
    pageCanvas.width = Math.min(this.canvasWidth, Math.ceil(viewport.width));
    pageCanvas.height = Math.min(this.canvasHeight, Math.ceil(viewport.height));
    await page.render({ canvas: pageCanvas, viewport }).promise;

    const output = window.document.createElement('canvas');
    output.width = this.canvasWidth;
    output.height = this.canvasHeight;
    const context = output.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas is not supported in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, output.width, output.height);
    context.drawImage(pageCanvas, Math.round((output.width - pageCanvas.width) / 2), Math.round((output.height - pageCanvas.height) / 2));

    const blob = await new Promise<Blob>((resolve, reject) =>
      output.toBlob((result) => (result ? resolve(result) : reject(new Error('Could not encode page image.'))), 'image/jpeg', 0.92),
    );
    page.cleanup();
    // Release canvas memory eagerly (important on mobile).
    pageCanvas.width = pageCanvas.height = 0;
    output.width = output.height = 0;
    return URL.createObjectURL(blob);
  }

  destroy() {
    this.destroyed = true;
    this.network.abort();
    this.waiters.forEach((list) => list.forEach((waiter) => waiter.reject(new Error('destroyed'))));
    this.waiters.clear();
    this.queue = [];
    this.listeners.clear();
    this.cache.forEach((url) => URL.revokeObjectURL(url));
    this.cache.clear();
    void this.task.destroy().catch(() => undefined);
  }
}

/** Render resolution that stays sharp on this screen (HiDPI, up to 150% zoom). */
export const getMaxRenderDimension = () => {
  const dpr = window.devicePixelRatio || 1;
  const screenLongSide = Math.max(window.screen.width, window.screen.height);
  return Math.round(Math.min(3000, Math.max(1600, screenLongSide * dpr)));
};
