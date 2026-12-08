// Server-side PDF validation and inspection with PDF.js (no browser involved).
// Never trusts the client: page count, page sizes and the cover all come from here.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const pdfjsRoot = path.join(process.cwd(), 'node_modules', 'pdfjs-dist');
// PDF.js requires a trailing "/" (also on Windows; Node's fs accepts forward slashes).
const assetDir = (dir: string) => `${path.join(pdfjsRoot, dir).replace(/\\/g, '/')}/`;

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfjs() {
  pdfjsPromise ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(pdfjsRoot, 'legacy', 'build', 'pdf.worker.mjs')).href;
    return pdfjs;
  });
  return pdfjsPromise;
}

export class PdfValidationError extends Error {}

export interface PdfInspection {
  pageCount: number;
  /** Largest page box (points); every page fits inside it without distortion. */
  pageWidth: number;
  pageHeight: number;
  aspectRatio: number;
  mixedPageSizes: boolean;
}

/** `%PDF-` must appear within the first KB (the spec allows leading junk). */
export function looksLikePdf(head: Buffer) {
  return head.subarray(0, 1024).includes(Buffer.from('%PDF-'));
}

const COVER_WIDTH = 900;

export async function inspectPdf(data: Uint8Array, options: { cover?: boolean } = {}): Promise<PdfInspection & { cover: Buffer | null }> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data,
    cMapUrl: assetDir('cmaps'),
    standardFontDataUrl: assetDir('standard_fonts'),
    wasmUrl: assetDir('wasm'),
    iccUrl: assetDir('iccs'),
    stopAtErrors: false,
  });

  let document;
  try {
    document = await task.promise;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    if (error instanceof pdfjs.PasswordException) throw new PdfValidationError('This PDF is password-protected. Please upload an unprotected file.');
    throw new PdfValidationError('This file could not be read as a PDF. It may be damaged or not a real PDF.');
  }

  try {
    if (document.numPages < 1) throw new PdfValidationError('This PDF has no pages.');
    let pageWidth = 0;
    let pageHeight = 0;
    let firstSize = '';
    let mixedPageSizes = false;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const { width, height } = page.getViewport({ scale: 1 }); // respects /Rotate
      const size = `${Math.round(width)}x${Math.round(height)}`;
      if (pageNumber === 1) firstSize = size;
      else if (size !== firstSize) mixedPageSizes = true;
      pageWidth = Math.max(pageWidth, width);
      pageHeight = Math.max(pageHeight, height);
      page.cleanup();
    }
    if (!(pageWidth > 0 && pageHeight > 0)) throw new PdfValidationError('The PDF pages have no valid size.');

    let cover: Buffer | null = null;
    if (options.cover) {
      try {
        cover = await renderCover(document);
      } catch (error) {
        // A missing cover is not fatal; the admin UI shows a placeholder.
        console.warn('[pdf] cover rendering failed', error);
      }
    }

    return { pageCount: document.numPages, pageWidth, pageHeight, aspectRatio: pageWidth / pageHeight, mixedPageSizes, cover };
  } finally {
    await task.destroy().catch(() => undefined);
  }
}

type PdfDocument = Awaited<ReturnType<PdfJs['getDocument']>['promise']>;

async function renderCover(document: PdfDocument) {
  const page = await document.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: COVER_WIDTH / base.width });
  // In Node, PDF.js' canvas factory is backed by @napi-rs/canvas.
  const factory = document.canvasFactory as { create(width: number, height: number): { canvas: unknown } };
  const { canvas } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height)) as {
    canvas: HTMLCanvasElement & { encode(format: 'jpeg', quality: number): Promise<Buffer> };
  };
  await page.render({ canvas, viewport }).promise;
  const jpeg = await canvas.encode('jpeg', 84);
  page.cleanup();
  return jpeg;
}
