'use client';

import { CheckCircle2, FileUp, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { uploadPdf, type UploadedPdf, type UploadProgress } from '@/lib/clientApi';
import { describePageSize, formatBytes } from '@/lib/domain';
import styles from './upload.module.css';

interface Props {
  maxBytes: number;
  uploaded: UploadedPdf | null;
  onUploaded: (upload: UploadedPdf | null) => void;
  /** Called while an upload is running (to lock navigation). */
  onBusyChange?: (busy: boolean) => void;
}

const STAGES = ['uploading', 'validating', 'inspecting', 'cover', 'storing'] as const;
const STAGE_LABEL: Record<(typeof STAGES)[number], string> = {
  uploading: 'Uploading',
  validating: 'Validating',
  inspecting: 'Reading pages',
  cover: 'Generating cover',
  storing: 'Storing privately',
};

export function PdfUploadField({ maxBytes, uploaded, onUploaded, onBusyChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const start = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const looksPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!looksPdf) return setError('Only PDF files can be uploaded.');
    if (file.size > maxBytes) return setError(`This file is ${formatBytes(file.size)}; the limit is ${formatBytes(maxBytes)}.`);
    if (file.size === 0) return setError('This file is empty.');

    setFileName(file.name);
    onUploaded(null);
    setProgress({ phase: 'uploading', percent: 0 });
    onBusyChange?.(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await uploadPdf(file, setProgress, controller.signal);
      onUploaded(result);
    } catch (caught) {
      const message = (caught as Error).message;
      if (message !== 'Upload cancelled.') setError(message);
    } finally {
      setProgress(null);
      abortRef.current = null;
      onBusyChange?.(false);
    }
  };

  if (progress) {
    const activeStage = progress.phase === 'uploading' ? 'uploading' : (progress.stage as (typeof STAGES)[number]);
    const activeIndex = Math.max(0, STAGES.indexOf(activeStage));
    return (
      <div className={styles.progress} role="status" aria-live="polite">
        <div className={styles.progressHead}>
          <strong className={styles.fileName}>{fileName}</strong>
          <Button size="sm" variant="ghost" onClick={() => abortRef.current?.abort()} disabled={progress.phase !== 'uploading'}>Cancel</Button>
        </div>
        <div className={styles.track} aria-hidden="true">
          <div className={styles.fill} style={{ width: `${progress.phase === 'uploading' ? progress.percent * 0.7 : 70 + activeIndex * 7}%` }} />
        </div>
        <p className={styles.progressText}>
          {progress.phase === 'uploading' ? `Uploading PDF… ${progress.percent}%` : progress.message}
        </p>
        <ol className={styles.stages}>
          {STAGES.map((stage, index) => (
            <li key={stage} className={index < activeIndex ? styles.stageDone : index === activeIndex ? styles.stageActive : undefined}>
              {STAGE_LABEL[stage]}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (uploaded) {
    return (
      <div className={styles.summary}>
        <div className={styles.summaryCover} style={{ aspectRatio: String(uploaded.aspectRatio) }}>
          {uploaded.hasCover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/uploads/${uploaded.id}/cover`} alt="Cover preview (page 1)" />
          )}
        </div>
        <div className={styles.summaryBody}>
          <p className={styles.ok}><CheckCircle2 aria-hidden="true" /> PDF validated on the server</p>
          <h3 className={styles.summaryName}>{uploaded.fileName}</h3>
          <dl className={styles.facts}>
            <div><dt>Pages</dt><dd>{uploaded.pageCount}</dd></div>
            <div><dt>Page size</dt><dd>{describePageSize(uploaded.pageWidth, uploaded.pageHeight)}</dd></div>
            <div><dt>Aspect ratio</dt><dd>{uploaded.aspectRatio.toFixed(3)}</dd></div>
            <div><dt>File size</dt><dd>{formatBytes(uploaded.fileSize)}</dd></div>
          </dl>
          {uploaded.mixedPageSizes && <p className={styles.note}>Pages have different sizes. Each page is shown at its true proportions, centred on a common page.</p>}
          <Button size="sm" icon={<RotateCcw />} onClick={() => inputRef.current?.click()}>Choose a different PDF</Button>
          <input ref={inputRef} type="file" hidden accept="application/pdf,.pdf" onChange={(event) => { void start(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div
        className={`${styles.dropzone} ${dragging ? styles.dragging : ''}`}
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          event.preventDefault();
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void start(event.dataTransfer.files?.[0]);
        }}
      >
        <FileUp className={styles.dropIcon} aria-hidden="true" />
        <strong>Drag & drop a PDF here</strong>
        <span className={styles.or}>or</span>
        <Button variant="primary" onClick={() => inputRef.current?.click()}>Browse PDF</Button>
        <small className={styles.dropHint}>
          A normal multi-page PDF — one PDF page per publication page, no manual spreads. A4, A5, portrait, landscape, square and custom sizes are supported. Up to {formatBytes(maxBytes)}.
        </small>
        <input ref={inputRef} type="file" hidden accept="application/pdf,.pdf" onChange={(event) => { void start(event.target.files?.[0]); event.target.value = ''; }} />
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}
