'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import styles from '@/app/(public)/site.module.css';

export type RailVariant = 'publication' | 'podcast' | 'social';

interface Props {
  /** Anchor id of the section (e.g. "publications"). */
  id: string;
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  /** What the cards are, for the arrow labels ("publications", "episodes", "posts"). */
  itemName: string;
  viewAll: { href: string; label: string };
  /** Card proportions differ per content type (portrait cover, 16:9 video, 1:1 post). */
  variant: RailVariant;
  /** Dark band (used for the podcast section). */
  dark?: boolean;
  /** Small line under the rail (e.g. a "follow" link or a coming-soon note). */
  footnote?: ReactNode;
  children: ReactNode[];
}

const VARIANT_CLASS: Record<RailVariant, string> = {
  publication: styles.trackPublication,
  podcast: styles.trackPodcast,
  social: styles.trackSocial,
};

/**
 * Homepage content rail: section heading, "View all", arrows and a horizontal
 * carousel built on native scrolling — trackpad/mouse-wheel and touch swipes
 * work as usual (vertical page scrolling is never blocked), scroll-snap aligns
 * the cards, and on desktop the mouse can drag. Arrows move one "page". No autoplay.
 */
export function ContentRail({ id, eyebrow, title, intro, itemName, viewAll, variant, dark = false, footnote, children }: Props) {
  const trackRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const [dragging, setDragging] = useState(false);
  const trackId = useId();
  const headingId = `${id}-heading`;

  const updateEdges = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    setEdges({ start: track.scrollLeft <= 2, end: track.scrollLeft + track.clientWidth >= track.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateEdges();
    track.addEventListener('scroll', updateEdges, { passive: true });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(track);
    return () => {
      track.removeEventListener('scroll', updateEdges);
      observer.disconnect();
    };
  }, [updateEdges]);

  const page = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({ left: direction * track.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
  };

  // Mouse drag (touch/trackpad already scroll natively).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let startX = 0;
    let startScroll = 0;
    let moved = false;
    let active = false;

    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      active = true;
      moved = false;
      startX = event.clientX;
      startScroll = track.scrollLeft;
    };
    const onMove = (event: PointerEvent) => {
      if (!active) return;
      const dx = event.clientX - startX;
      if (!moved && Math.abs(dx) > 5) {
        moved = true;
        setDragging(true);
        track.setPointerCapture(event.pointerId);
      }
      if (moved) track.scrollLeft = startScroll - dx;
    };
    const onUp = (event: PointerEvent) => {
      if (!active) return;
      active = false;
      if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
      if (moved) {
        setDragging(false);
        // Let snapping settle on the nearest card.
        const card = track.querySelector('li');
        const step = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || '0') : track.clientWidth;
        track.scrollTo({ left: Math.round(track.scrollLeft / step) * step, behavior: 'smooth' });
      }
    };
    // A drag must not also open the card under the pointer.
    const onClick = (event: MouseEvent) => {
      if (moved) {
        event.preventDefault();
        event.stopPropagation();
        moved = false;
      }
    };
    track.addEventListener('pointerdown', onDown);
    track.addEventListener('pointermove', onMove);
    track.addEventListener('pointerup', onUp);
    track.addEventListener('pointercancel', onUp);
    track.addEventListener('click', onClick, true);
    return () => {
      track.removeEventListener('pointerdown', onDown);
      track.removeEventListener('pointermove', onMove);
      track.removeEventListener('pointerup', onUp);
      track.removeEventListener('pointercancel', onUp);
      track.removeEventListener('click', onClick, true);
    };
  }, []);

  const scrollable = !(edges.start && edges.end);
  const viewAllLink = (
    <Link href={viewAll.href} className={styles.viewAll}>
      {viewAll.label} <span aria-hidden="true">→</span>
    </Link>
  );

  return (
    <section id={id} className={`${styles.railSection} ${dark ? styles.railDark : ''}`} aria-labelledby={headingId}>
      <div className={styles.publicationsHead}>
        <div>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h2 id={headingId}>{title}</h2>
          {intro && <p>{intro}</p>}
        </div>
        <div className={styles.carouselControls}>
          {viewAllLink}
          {scrollable && (
            <>
              <button type="button" className={styles.arrow} aria-controls={trackId} aria-label={`Previous ${itemName}`} disabled={edges.start} onClick={() => page(-1)}>←</button>
              <button type="button" className={styles.arrow} aria-controls={trackId} aria-label={`Next ${itemName}`} disabled={edges.end} onClick={() => page(1)}>→</button>
            </>
          )}
        </div>
      </div>
      <div className={styles.carousel} aria-roledescription="carousel" aria-label={title}>
        <ul id={trackId} ref={trackRef} className={`${styles.track} ${VARIANT_CLASS[variant]} ${dragging ? styles.trackDragging : ''}`}>
          {children.map((child, index) => (
            <li key={index} aria-roledescription="slide" aria-label={`${index + 1} of ${children.length}`}>
              {child}
            </li>
          ))}
        </ul>
      </div>
      {footnote && <p className={styles.railFootnote}>{footnote}</p>}
      <div className={styles.viewAllMobile}>{viewAllLink}</div>
    </section>
  );
}
