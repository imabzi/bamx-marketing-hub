import { useEffect, useRef, useState } from 'react';

interface PageSliderProps {
  page: number;
  pageCount: number;
  label: string;
  onChange: (page: number) => void;
}

export function PageSlider({ page, pageCount, label, onChange }: PageSliderProps) {
  const max = Math.max(0, pageCount - 1);
  // While the thumb is dragged the slider shows a local draft and only flips
  // the book on release; flipping on every step would fight the animation.
  const [draft, setDraft] = useState<number | null>(null);
  const draftRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  // Target of the flip in progress, so the thumb doesn't jump back until the book arrives.
  const [pending, setPending] = useState<{ from: number; to: number } | null>(null);
  if (pending && pending.from !== page) setPending(null);
  // The book may not move at all (target already on the visible spread).
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(null), 1500);
    return () => window.clearTimeout(timer);
  }, [pending]);

  const updateDraft = (value: number | null) => {
    draftRef.current = value;
    setDraft(value);
  };

  const commit = (value: number) => {
    updateDraft(null);
    if (value === page) return;
    setPending({ from: page, to: value });
    onChange(value);
  };

  const startDrag = () => {
    draggingRef.current = true;
    const end = () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      draggingRef.current = false;
      if (draftRef.current !== null) commit(draftRef.current);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const value = draft ?? pending?.to ?? Math.min(page, max);
  const shownLabel = draft === null ? label : `${String(draft + 1).padStart(2, '0')} / ${String(pageCount).padStart(2, '0')}`;

  return (
    <div className="page-slider-wrap">
      <div className="page-slider-label"><span>{shownLabel}</span></div>
      <div className="page-slider-row">
        <span>01</span>
        <input
          className="page-slider"
          type="range"
          min={0}
          max={max}
          value={value}
          onPointerDown={startDrag}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (draggingRef.current) updateDraft(next);
            else commit(next);
          }}
          aria-label="Go to page"
          aria-valuetext={shownLabel}
        />
        <span>{String(pageCount).padStart(2, '0')}</span>
      </div>
    </div>
  );
}
