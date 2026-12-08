// Client-safe domain types, labels and helpers (no server imports).

export type Role = 'ADMIN' | 'EDITOR' | 'VIEWER';
export type PublicationStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';

export const ROLES: Role[] = ['ADMIN', 'EDITOR', 'VIEWER'];
export const STATUSES: PublicationStatus[] = ['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'];

export const ROLE_LABEL: Record<Role, string> = { ADMIN: 'Admin', EDITOR: 'Editor', VIEWER: 'Viewer' };
export const ROLE_DESCRIPTION: Record<Role, string> = {
  ADMIN: 'Full access, including users, settings, version restore and permanent delete.',
  EDITOR: 'Upload, edit, replace PDFs, publish, unpublish and archive.',
  VIEWER: 'Browse, preview and see analytics. Cannot change content.',
};
export const STATUS_LABEL: Record<PublicationStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  UNPUBLISHED: 'Unpublished',
  ARCHIVED: 'Archived',
};

export const LANGUAGES: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'Arabic' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'es', label: 'Spanish' },
  { code: 'it', label: 'Italian' },
  { code: 'ru', label: 'Russian' },
  { code: 'zh', label: 'Chinese' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ur', label: 'Urdu' },
];
export const languageLabel = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MAX = 80;

/** "BAMX Horizon", "October 2026" → "bamx-horizon-october-2026" */
export function slugify(...parts: (string | null | undefined)[]) {
  return parts
    .filter(Boolean)
    .join(' ')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

const POINTS_PER_MM = 72 / 25.4;
const PAPER_SIZES = [
  { name: 'A3', w: 297, h: 420 },
  { name: 'A4', w: 210, h: 297 },
  { name: 'A5', w: 148, h: 210 },
  { name: 'Letter', w: 215.9, h: 279.4 },
];

/** "A4 portrait · 210 × 297 mm" from PDF points. */
export function describePageSize(widthPt: number, heightPt: number) {
  const w = widthPt / POINTS_PER_MM;
  const h = heightPt / POINTS_PER_MM;
  const orientation = Math.abs(w - h) < 2 ? 'square' : w > h ? 'landscape' : 'portrait';
  const short = Math.min(w, h);
  const long = Math.max(w, h);
  const paper = PAPER_SIZES.find((p) => Math.abs(p.w - short) < 2 && Math.abs(p.h - long) < 2);
  const dims = `${Math.round(w)} × ${Math.round(h)} mm`;
  return paper ? `${paper.name} ${orientation} · ${dims}` : `Custom ${orientation} · ${dims}`;
}

export function formatDate(value: string | Date | null | undefined, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date);
}

/**
 * Date-times are shown in BAMX's business time zone. It must be fixed (not the
 * runtime's zone): the server (UTC on Vercel) and the browser render the same
 * component, and different text breaks React hydration.
 */
export const DISPLAY_TIME_ZONE = 'Asia/Dubai';

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: DISPLAY_TIME_ZONE }).format(date);
}

/** Stable public URL path of a publication (owned by the publication record, not a PDF version). */
export const publicPath = (slug: string) => `/publications/${slug}`;

const normalise = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * "BAMX Horizon — October 2026" + issue "October 2026" → "BAMX Horizon — October 2026"
 * (the issue is only appended when the title does not already contain it).
 */
export function fullTitle(title: string, issue?: string | null) {
  if (!issue || normalise(title).includes(normalise(issue))) return title;
  return `${title} — ${issue}`;
}

/**
 * Short card title: drops a trailing " — <issue>" that the card already shows
 * on its own line ("BAMX Horizon — October 2026" → "BAMX Horizon").
 */
export function cardTitle(title: string, issue?: string | null) {
  if (!issue) return title;
  const escaped = issue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripped = title.replace(new RegExp(`\\s*[—–\\-:|·]\\s*${escaped}\\s*$`, 'i'), '').trim();
  return stripped || title;
}

/* ---------- Podcasts & social posts ---------- */

export type ContentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export const CONTENT_STATUSES: ContentStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
export const CONTENT_STATUS_LABEL: Record<ContentStatus, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived' };

export type SocialPlatform = 'INSTAGRAM' | 'LINKEDIN' | 'YOUTUBE' | 'FACEBOOK' | 'X' | 'TIKTOK';
export const SOCIAL_PLATFORMS: SocialPlatform[] = ['INSTAGRAM', 'LINKEDIN', 'YOUTUBE', 'FACEBOOK', 'X', 'TIKTOK'];
export const SOCIAL_PLATFORM_LABEL: Record<SocialPlatform, string> = {
  INSTAGRAM: 'Instagram',
  LINKEDIN: 'LinkedIn',
  YOUTUBE: 'YouTube',
  FACEBOOK: 'Facebook',
  X: 'X',
  TIKTOK: 'TikTok',
};
/** Hosts a post URL may point to, per platform (checked on save). */
export const SOCIAL_PLATFORM_HOSTS: Record<SocialPlatform, string[]> = {
  INSTAGRAM: ['instagram.com'],
  LINKEDIN: ['linkedin.com'],
  YOUTUBE: ['youtube.com', 'youtu.be'],
  FACEBOOK: ['facebook.com', 'fb.watch'],
  X: ['x.com', 'twitter.com'],
  TIKTOK: ['tiktok.com'],
};

export function hostMatches(url: string, hosts: string[]) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}
