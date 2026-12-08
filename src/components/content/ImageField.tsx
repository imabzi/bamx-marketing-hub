'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import styles from './content.module.css';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp';

interface Props {
  label: string;
  hint: string;
  /** Currently stored image (URL), if any. */
  currentUrl: string | null;
  /** Shown when there is no image (e.g. the YouTube thumbnail). */
  fallbackUrl?: string | null;
  aspect: '16 / 9' | '1 / 1';
  file: File | null;
  onFile: (file: File | null) => void;
  /** Remove the stored image on save. */
  removed: boolean;
  onRemove: (removed: boolean) => void;
  error?: string | null;
  disabled?: boolean;
  /** Whether a stored image may be removed (social posts always need one). */
  allowRemove?: boolean;
}

/** Image picker with preview; the image is uploaded when the dialog is saved. */
export function ImageField({ label, hint, currentUrl, fallbackUrl, aspect, file, onFile, removed, onRemove, error, disabled, allowRemove = true }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // The object URL is created when a file is chosen; it only shows while that
  // file is still the selected one, and is released when replaced or unmounted.
  const preview = picked && picked.file === file ? picked.url : null;
  useEffect(() => {
    if (!picked) return;
    return () => URL.revokeObjectURL(picked.url);
  }, [picked]);

  const shown = preview ?? (removed ? null : currentUrl) ?? fallbackUrl ?? null;
  const message = localError ?? error ?? null;

  return (
    <div className={styles.imageField}>
      <span className={styles.imageLabel} id={`${id}-label`}>{label}</span>
      <div className={styles.imageRow}>
        <div className={styles.imagePreview} style={{ aspectRatio: aspect }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shown ? <img src={shown} alt="" /> : <ImagePlus aria-hidden="true" />}
          {!preview && !currentUrl && fallbackUrl && <span className={styles.imageBadge}>YouTube thumbnail</span>}
        </div>
        <div className={styles.imageActions}>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="visually-hidden"
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-hint`}
            disabled={disabled}
            onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              event.target.value = '';
              if (!chosen) return;
              if (!ACCEPT.split(',').includes(chosen.type)) return setLocalError('Choose a JPEG, PNG or WebP image.');
              if (chosen.size > MAX_IMAGE_BYTES) return setLocalError('The image must be smaller than 4 MB.');
              setLocalError(null);
              setPicked({ file: chosen, url: URL.createObjectURL(chosen) });
              onRemove(false);
              onFile(chosen);
            }}
          />
          <Button size="sm" icon={<ImagePlus />} onClick={() => inputRef.current?.click()} disabled={disabled}>
            {shown && (preview || currentUrl) ? 'Replace image' : 'Choose image'}
          </Button>
          {(file || (allowRemove && currentUrl && !removed)) && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 />}
              disabled={disabled}
              onClick={() => {
                onFile(null);
                if (currentUrl) onRemove(true);
              }}
            >
              Remove
            </Button>
          )}
          <span id={`${id}-hint`} className={message ? styles.imageError : styles.imageHint} role={message ? 'alert' : undefined}>
            {message ?? hint}
          </span>
        </div>
      </div>
    </div>
  );
}
