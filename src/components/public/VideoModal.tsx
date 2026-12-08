'use client';

import { useEffect, useRef, useState } from 'react';
import styles from '@/app/(public)/site.module.css';
import { youtubeEmbedSrc, youtubeWatchUrl } from '@/lib/youtube';

interface YTPlayer {
  destroy(): void;
}
interface YTNamespace {
  Player: new (element: HTMLElement, options: Record<string, unknown>) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

/** Loads YouTube's IFrame API once, only when a visitor opens a video. */
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error('YouTube API unavailable'));
    };
    document.head.append(script);
  });
  return apiPromise;
}

// Player errors meaning "this video cannot be played here" (removed, private, or embedding disabled).
const NOT_EMBEDDABLE = new Set([2, 5, 100, 101, 150]);

interface Props {
  videoId: string;
  title: string;
  subtitle?: string | null;
  onClose: () => void;
}

/**
 * Lightbox with an embedded YouTube player (privacy-enhanced youtube-nocookie
 * host). Uses a native modal <dialog> (focus is trapped and restored, Esc
 * closes). If the video cannot be embedded, it offers "Watch on YouTube".
 */
export function VideoModal({ videoId, title, subtitle, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'blocked' | 'fallback'>('loading');
  const watchUrl = youtubeWatchUrl(videoId);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    let player: YTPlayer | null = null;
    let cancelled = false;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) return;
        const target = document.createElement('div');
        mountRef.current.replaceChildren(target);
        player = new YT.Player(target, {
          host: 'https://www.youtube-nocookie.com',
          videoId,
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, origin: window.location.origin },
          events: {
            onReady: () => !cancelled && setState('ready'),
            onError: (event: { data: number }) => {
              if (!cancelled && NOT_EMBEDDABLE.has(event.data)) setState('blocked');
            },
          },
        });
      })
      // The API script can be blocked (e.g. by a content blocker): fall back to a plain embed.
      .catch(() => !cancelled && setState('fallback'));
    return () => {
      cancelled = true;
      try {
        player?.destroy();
      } catch {
        // The player node may already be gone (e.g. replaced by the fallback message).
      }
    };
  }, [videoId]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.videoModal}
      aria-labelledby="video-modal-title"
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop (outside the panel) closes the modal.
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
      <div className={styles.videoModalPanel}>
        <div className={styles.videoModalHead}>
          <div>
            <h2 id="video-modal-title">{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className={styles.videoModalClose} onClick={() => dialogRef.current?.close()} aria-label="Close video">
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className={styles.videoModalFrame}>
          {state === 'blocked' ? (
            <div className={styles.videoBlocked}>
              <p>This video can only be watched on YouTube.</p>
              <a href={watchUrl} target="_blank" rel="noopener noreferrer" className={styles.viewAll}>
                Watch on YouTube <span aria-hidden="true">↗</span>
              </a>
            </div>
          ) : state === 'fallback' ? (
            <iframe
              src={youtubeEmbedSrc(videoId)}
              title={title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div ref={mountRef} className={styles.videoMount} aria-busy={state === 'loading'} />
          )}
        </div>
        <div className={styles.videoModalFoot}>
          <a href={watchUrl} target="_blank" rel="noopener noreferrer">
            Watch on YouTube <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </dialog>
  );
}
