// The single read path for publications on the public website. Everything
// comes from the same database the Admin writes to — publishing in the Admin
// makes a publication appear here, unpublishing/archiving removes it.
import type { Prisma } from '@/generated/prisma/client';
import { db } from './db';
import { getPublicWorkspace } from './publicData';

export interface PublicPublicationCard {
  slug: string;
  title: string;
  subtitle: string | null;
  issue: string | null;
  collectionName: string | null;
  collectionSlug: string | null;
  /** ISO date used for display and sorting (publication date, else first publish date). */
  date: string | null;
  /** Lightweight stored cover JPEG (never the PDF). */
  coverUrl: string | null;
  aspectRatio: number;
}

export interface PublicFilters {
  collection?: string;
  year?: string;
  q?: string;
}

/** Visible in public listings: published, has a PDF, and listed in the directory. */
const listedWhere = (workspaceId: string): Prisma.PublicationWhereInput => ({
  workspaceId,
  status: 'PUBLISHED',
  listed: true,
  currentVersionId: { not: null },
});

const coverPath = (slug: string, sha: string) => `/api/public/p/${slug}/file?kind=cover&v=${sha.slice(0, 12)}`;

export async function listPublishedPublications(filters: PublicFilters = {}, limit?: number): Promise<PublicPublicationCard[]> {
  const workspace = await getPublicWorkspace();
  if (!workspace) return [];

  const and: Prisma.PublicationWhereInput[] = [listedWhere(workspace.id)];
  if (filters.collection) and.push({ collection: { slug: filters.collection } });
  const q = filters.q?.trim();
  if (q) {
    const contains = { contains: q, mode: 'insensitive' as const };
    and.push({ OR: [{ title: contains }, { subtitle: contains }, { issue: contains }, { description: contains }, { collection: { name: contains } }] });
  }

  const rows = await db.publication.findMany({
    where: { AND: and },
    select: {
      slug: true,
      title: true,
      subtitle: true,
      issue: true,
      publicationDate: true,
      publishedAt: true,
      collection: { select: { name: true, slug: true } },
      currentVersion: { select: { coverKey: true, aspectRatio: true, sha256: true } },
    },
  });

  // Newest first by publication date, falling back to when it was published.
  const cards = rows
    .map((row) => {
      const date = row.publicationDate ?? row.publishedAt;
      return {
        slug: row.slug,
        title: row.title,
        subtitle: row.subtitle,
        issue: row.issue,
        collectionName: row.collection?.name ?? null,
        collectionSlug: row.collection?.slug ?? null,
        date: date?.toISOString() ?? null,
        coverUrl: row.currentVersion?.coverKey ? coverPath(row.slug, row.currentVersion.sha256) : null,
        aspectRatio: row.currentVersion?.aspectRatio ?? 0.707,
      };
    })
    .filter((card) => !filters.year || card.date?.startsWith(filters.year))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  return limit ? cards.slice(0, limit) : cards;
}

/** Collections that currently have at least one public publication (for filters). */
export async function listPublicCollections() {
  const workspace = await getPublicWorkspace();
  if (!workspace) return [];
  return db.collection.findMany({
    where: { workspaceId: workspace.id, publications: { some: listedWhere(workspace.id) } },
    orderBy: { name: 'asc' },
    select: { slug: true, name: true },
  });
}

/** Years that have public publications (for the year filter). */
export async function listPublicYears() {
  const cards = await listPublishedPublications();
  return [...new Set(cards.map((card) => card.date?.slice(0, 4)).filter((year): year is string => Boolean(year)))].sort().reverse();
}

/** "October 2026" style label for a card (issue wins, else the date). */
export function publicationDateLabel(card: Pick<PublicPublicationCard, 'issue' | 'date'>) {
  if (card.issue) return card.issue;
  if (!card.date) return null;
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(card.date));
}
