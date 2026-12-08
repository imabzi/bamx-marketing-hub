'use client';

import dynamic from 'next/dynamic';
import { useId, useState } from 'react';
import styles from '@/app/(public)/site.module.css';
import type { PublicPodcastCard } from '@/lib/content';
import type { PodcastPlaceholder } from '@/content/homepagePlaceholders';
import { youtubeThumbnail, youtubeWatchUrl } from '@/lib/youtube';

// The modal (and YouTube's player) is only loaded when a visitor opens a video.
const VideoModal = dynamic(() => import('./VideoModal').then((m) => m.VideoModal), { ssr: false });

const formatDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8.5 5.8v12.4a.8.8 0 0 0 1.2.7l9.8-6.2a.8.8 0 0 0 0-1.4L9.7 5.1a.8.8 0 0 0-1.2.7Z" />
    </svg>
  );
}

/** Branded thumbnail used when an episode has no image yet (and for the template cards). */
function XtalksArt({ episode }: { episode?: string }) {
  return (
    <span className={styles.xtalksArt} aria-hidden="true">
      <span className={styles.xtalksWord}>Xtalks</span>
      <span className={styles.xtalksBy}>by BAMX</span>
      {episode && <span className={styles.xtalksEpisode}>EP {episode}</span>}
    </span>
  );
}

const THUMB_SIZES = '(max-width: 560px) 85vw, (max-width: 840px) 45vw, (max-width: 1200px) 32vw, 340px';

/** A published episode: opens the video modal when it has a YouTube link, otherwise shows "Coming soon". */
export function PodcastCard({ podcast }: { podcast: PublicPodcastCard }) {
  const [open, setOpen] = useState(false);
  const describedBy = useId();
  const playable = Boolean(podcast.youtubeId);
  const meta = [podcast.guest, podcast.date ? formatDate(podcast.date) : null].filter(Boolean).join(' · ');

  const thumb = podcast.thumbnailUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${podcast.thumbnailUrl}&w=640`}
      srcSet={[320, 480, 640, 960].map((w) => `${podcast.thumbnailUrl}&w=${w} ${w}w`).join(', ')}
      sizes={THUMB_SIZES}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
    />
  ) : podcast.youtubeId ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={youtubeThumbnail(podcast.youtubeId)} alt="" loading="lazy" decoding="async" draggable={false} />
  ) : (
    <XtalksArt />
  );

  return (
    <article className={styles.podCard}>
      <button
        type="button"
        className={styles.podThumb}
        aria-disabled={!playable || undefined}
        aria-describedby={describedBy}
        aria-label={playable ? `Play ${podcast.title}` : `${podcast.title} — video coming soon`}
        onClick={() => playable && setOpen(true)}
      >
        {thumb}
        <span className={`${styles.playButton} ${playable ? '' : styles.playButtonDisabled}`}>
          <PlayIcon />
        </span>
        {!playable && <span className={styles.comingSoon}>Coming soon</span>}
      </button>
      <div className={styles.podMeta} id={describedBy}>
        <span className={styles.podLabel}>{playable ? 'Video podcast' : 'Video · coming soon'}</span>
        <h3 className={styles.podTitle}>{podcast.title}</h3>
        {podcast.subtitle && <p className={styles.podSubtitle}>{podcast.subtitle}</p>}
        {meta && <p className={styles.podInfo}>{meta}</p>}
        {playable && (
          <a className={styles.podYoutube} href={youtubeWatchUrl(podcast.youtubeId!)} target="_blank" rel="noopener noreferrer">
            Watch on YouTube <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
      {open && podcast.youtubeId && (
        <VideoModal videoId={podcast.youtubeId} title={podcast.title} subtitle={meta || podcast.subtitle} onClose={() => setOpen(false)} />
      )}
    </article>
  );
}

/** Template card shown while no episode is published: clearly disabled, no links. */
export function PodcastPlaceholderCard({ placeholder }: { placeholder: PodcastPlaceholder }) {
  const describedBy = useId();
  return (
    <article className={`${styles.podCard} ${styles.podPlaceholder}`}>
      <button type="button" className={styles.podThumb} aria-disabled="true" aria-describedby={describedBy} aria-label={`${placeholder.title} — coming soon, not yet available`}>
        <XtalksArt episode={placeholder.episode} />
        <span className={`${styles.playButton} ${styles.playButtonDisabled}`}>
          <PlayIcon />
        </span>
        <span className={styles.comingSoon}>Coming soon</span>
      </button>
      <div className={styles.podMeta} id={describedBy}>
        <span className={styles.podLabel}>Video podcast</span>
        <h3 className={styles.podTitle}>{placeholder.title}</h3>
        <p className={styles.podInfo}>Episode details will appear here once it is published.</p>
      </div>
    </article>
  );
}
