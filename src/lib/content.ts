// Podcasts and social media posts: shared server logic and the public read path.
// Everything public comes from the database — publishing in the Admin makes an
// item appear on the homepage and its "View all" page; unpublishing/archiving
// removes it.
import type { ActivityAction, ContentStatus } from '@/generated/prisma/enums';
import type { SocialPlatform } from './domain';
import { db } from './db';
import { getPublicWorkspace } from './publicData';
import { youtubeVideoId } from './youtube';

/* ---------- Status changes ---------- */

/**
 * Fields to write when an item moves from `from` to `to`, and the activity to log.
 * `publishedAt` keeps the first publish time.
 */
export function statusTransition(kind: 'PODCAST' | 'SOCIAL_POST', from: ContentStatus | null, to: ContentStatus, publishedAt: Date | null) {
  const data = to === 'PUBLISHED' ? { status: to, publishedAt: publishedAt ?? new Date() } : { status: to };
  let action: ActivityAction | null = null;
  if (from !== to) {
    if (to === 'PUBLISHED') action = `${kind}_PUBLISHED`;
    else if (to === 'ARCHIVED') action = `${kind}_ARCHIVED`;
    else if (from === 'PUBLISHED') action = `${kind}_UNPUBLISHED`;
  }
  return { data, action };
}

/* ---------- Image URLs ---------- */

/** The random part of a storage key changes whenever the image is replaced → safe long caching. */
const fingerprint = (key: string) => /-([\w-]+)\.\w+$/.exec(key)?.[1]?.slice(0, 12) ?? 'x';

export const podcastThumbnailUrl = (id: string, key: string) => `/api/public/podcasts/${id}/thumbnail?v=${fingerprint(key)}`;
export const socialImageUrl = (id: string, key: string) => `/api/public/social-posts/${id}/image?v=${fingerprint(key)}`;

/* ---------- Public read path ---------- */

export interface PublicPodcastCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  guest: string | null;
  description: string | null;
  date: string | null;
  /** Uploaded thumbnail (our storage), else null. */
  thumbnailUrl: string | null;
  youtubeId: string | null;
}

export interface PublicSocialCard {
  id: string;
  platform: SocialPlatform;
  title: string | null;
  caption: string | null;
  date: string | null;
  imageUrl: string | null;
  externalUrl: string;
}

const newestFirst = [{ publicationDate: { sort: 'desc' as const, nulls: 'last' as const } }, { publishedAt: 'desc' as const }, { createdAt: 'desc' as const }];

export async function listPublishedPodcasts(limit?: number): Promise<PublicPodcastCard[]> {
  const workspace = await getPublicWorkspace();
  if (!workspace) return [];
  const rows = await db.podcast.findMany({ where: { workspaceId: workspace.id, status: 'PUBLISHED' }, orderBy: newestFirst, take: limit });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    guest: row.guest,
    description: row.description,
    date: (row.publicationDate ?? row.publishedAt)?.toISOString() ?? null,
    thumbnailUrl: row.thumbnailKey ? podcastThumbnailUrl(row.id, row.thumbnailKey) : null,
    youtubeId: youtubeVideoId(row.youtubeUrl),
  }));
}

export async function listPublishedSocialPosts(limit?: number): Promise<PublicSocialCard[]> {
  const workspace = await getPublicWorkspace();
  if (!workspace) return [];
  const rows = await db.socialPost.findMany({
    where: { workspaceId: workspace.id, status: 'PUBLISHED', imageKey: { not: null } },
    orderBy: newestFirst,
    take: limit,
  });
  return rows.map((row) => ({
    id: row.id,
    platform: row.platform,
    title: row.title,
    caption: row.caption,
    date: (row.publicationDate ?? row.publishedAt)?.toISOString() ?? null,
    imageUrl: row.imageKey ? socialImageUrl(row.id, row.imageKey) : null,
    externalUrl: row.externalUrl,
  }));
}

/** Loads a list for a public page without taking the page down if the database is unreachable. */
export async function safeList<T>(label: string, load: () => Promise<T[]>): Promise<{ items: T[]; failed: boolean }> {
  try {
    return { items: await load(), failed: false };
  } catch (error) {
    console.error(`[public] could not load ${label}`, error);
    return { items: [], failed: true };
  }
}
