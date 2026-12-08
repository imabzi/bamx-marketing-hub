// Client-side helpers for calling the admin API with readable errors.

export class ClientApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public field?: string,
  ) {
    super(message);
  }
}

export async function apiRequest<T = unknown>(url: string, options: { method?: string; json?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? (options.json === undefined ? 'GET' : 'POST'),
      headers: options.json === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.json === undefined ? undefined : JSON.stringify(options.json),
    });
  } catch {
    throw new ClientApiError('Could not reach the server. Check your connection and try again.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = data?.error;
    const message =
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : error?.message ?? `Request failed (${response.status}).`;
    throw new ClientApiError(message, response.status, error?.code, error?.field);
  }
  return data as T;
}

export interface UploadedPdf {
  id: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  pageWidth: number;
  pageHeight: number;
  aspectRatio: number;
  mixedPageSizes: boolean;
  hasCover: boolean;
}

export type UploadProgress =
  | { phase: 'uploading'; percent: number }
  | { phase: 'processing'; stage: string; message: string };

/**
 * Uploads a PDF with real upload progress, then follows the server's NDJSON
 * processing stages until the staged upload is ready. Where the server uses
 * Vercel Blob (request bodies are limited to 4.5 MB there), the browser first
 * uploads the file straight to the private store and the server then reads it
 * from there; otherwise the PDF is sent as the request body.
 */
export async function uploadPdf(file: File, onProgress: (progress: UploadProgress) => void, signal?: AbortSignal): Promise<UploadedPdf> {
  const { direct } = await apiRequest<{ direct: boolean }>('/api/uploads');
  if (!direct) return processPdf(file, { 'Content-Type': 'application/pdf', 'X-File-Name': encodeURIComponent(file.name) }, onProgress, signal);

  const { upload } = await import('@vercel/blob/client');
  let pathname: string;
  try {
    const blob = await upload(`incoming/${crypto.randomUUID()}.pdf`, file, {
      access: 'private',
      handleUploadUrl: '/api/uploads/blob',
      contentType: 'application/pdf',
      multipart: file.size > 8 * 1024 * 1024,
      abortSignal: signal,
      onUploadProgress: ({ percentage }) => onProgress({ phase: 'uploading', percent: Math.min(100, Math.round(percentage)) }),
    });
    pathname = blob.pathname;
  } catch (error) {
    if (signal?.aborted) throw new ClientApiError('Upload cancelled.', 0, 'aborted');
    console.error('[upload] direct upload failed', error);
    throw new ClientApiError('The upload failed. Check your connection and try again.', 0);
  }
  onProgress({ phase: 'processing', stage: 'validating', message: 'Checking the file…' });
  return processPdf(JSON.stringify({ pathname, fileName: file.name }), { 'Content-Type': 'application/json' }, onProgress, signal);
}

function processPdf(
  body: File | string,
  headers: Record<string, string>,
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<UploadedPdf> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads');
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);

    let consumed = 0;
    let finished = false;
    const readEvents = () => {
      const text = xhr.responseText;
      const lines = text.slice(consumed).split('\n');
      const complete = lines.slice(0, -1);
      consumed += complete.reduce((sum, line) => sum + line.length + 1, 0);
      for (const line of complete) {
        if (!line.trim()) continue;
        let event: { stage: string; message?: string; upload?: UploadedPdf };
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.stage === 'done' && event.upload) {
          finished = true;
          resolve(event.upload);
        } else if (event.stage === 'error') {
          finished = true;
          reject(new ClientApiError(event.message ?? 'The PDF could not be processed.', 422));
        } else {
          onProgress({ phase: 'processing', stage: event.stage, message: event.message ?? '' });
        }
      }
    };

    if (typeof body !== 'string') {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress({ phase: 'uploading', percent: Math.round((event.loaded / event.total) * 100) });
      };
      xhr.upload.onload = () => onProgress({ phase: 'processing', stage: 'validating', message: 'Checking the file…' });
    }
    xhr.onprogress = () => {
      if (xhr.status === 200) readEvents();
    };
    xhr.onload = () => {
      if (xhr.status !== 200) {
        let message = `Upload failed (${xhr.status}).`;
        try {
          message = JSON.parse(xhr.responseText).error?.message ?? message;
        } catch {
          /* not JSON */
        }
        if (xhr.status === 401) message = 'Your session has expired. Please sign in again.';
        reject(new ClientApiError(message, xhr.status));
        return;
      }
      readEvents();
      if (!finished) reject(new ClientApiError('The server did not finish processing the PDF. Please try again.', 500));
    };
    xhr.onerror = () => reject(new ClientApiError('The upload failed. Check your connection and try again.', 0));
    xhr.onabort = () => reject(new ClientApiError('Upload cancelled.', 0, 'aborted'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(body);
  });
}

/** Uploads an image (podcast thumbnail, social post image) as the raw request body (max 4 MB). */
export async function uploadImage<T = unknown>(url: string, file: File): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  } catch {
    throw new ClientApiError('Could not reach the server. Check your connection and try again.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ClientApiError(
      response.status === 413 ? 'The image must be smaller than 4 MB.' : data?.error?.message ?? `Upload failed (${response.status}).`,
      response.status,
      data?.error?.code,
    );
  }
  return data as T;
}
