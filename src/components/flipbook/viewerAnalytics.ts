// Lightweight first-party viewer analytics: an anonymous id per browser tab
// (sessionStorage, no cookies), batched and sent with sendBeacon.
type EventType = 'VIEW' | 'PAGE_VIEW' | 'PAGE_TURN';

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36);

function sessionId() {
  try {
    const existing = sessionStorage.getItem('bamx:sid');
    if (existing) return existing;
    const id = randomId();
    sessionStorage.setItem('bamx:sid', id);
    return id;
  } catch {
    return randomId();
  }
}

export interface ViewerAnalytics {
  view(): void;
  pagesVisible(pages: number[]): void;
  pageTurn(): void;
  dispose(): void;
}

export function createViewerAnalytics(slug: string): ViewerAnalytics {
  const sid = sessionId();
  const seenKey = `bamx:seen:${slug}`;
  let seen: Set<number>;
  try {
    seen = new Set(JSON.parse(sessionStorage.getItem(seenKey) ?? '[]') as number[]);
  } catch {
    seen = new Set();
  }
  let queue: { type: EventType; page?: number }[] = [];
  let timer: number | null = null;

  const flush = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if (queue.length === 0) return;
    const body = JSON.stringify({ slug, sessionId: sid, events: queue.slice(0, 50), referrer: document.referrer || null });
    queue = queue.slice(50);
    const blob = new Blob([body], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/public/events', blob)) {
      void fetch('/api/public/events', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => undefined);
    }
    if (queue.length) flush();
  };
  const push = (type: EventType, page?: number) => {
    queue.push({ type, page });
    timer ??= window.setTimeout(flush, 2500);
  };

  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);

  return {
    view: () => push('VIEW'),
    pagesVisible: (pages) => {
      for (const page of pages) {
        if (seen.has(page)) continue;
        seen.add(page);
        push('PAGE_VIEW', page);
      }
      try {
        sessionStorage.setItem(seenKey, JSON.stringify([...seen]));
      } catch {
        /* storage unavailable */
      }
    },
    pageTurn: () => push('PAGE_TURN'),
    dispose: () => {
      flush();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    },
  };
}
