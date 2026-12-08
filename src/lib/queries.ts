// Read queries for admin pages. Everything is scoped to the workspace — never
// to the signed-in user — so all members see the same shared library.
import type { Prisma } from '@/generated/prisma/client';
import type { ActivityView } from './activityText';
import { db } from './db';
import { STATUSES, type PublicationStatus } from './domain';

export const publicationCardInclude = {
  currentVersion: { select: { versionNumber: true, pageCount: true, aspectRatio: true, coverKey: true } },
  collection: { select: { id: true, name: true } },
  createdBy: { select: { name: true, email: true } },
  updatedBy: { select: { name: true, email: true } },
} satisfies Prisma.PublicationInclude;

type PublicationWithCard = Prisma.PublicationGetPayload<{ include: typeof publicationCardInclude }>;

export interface PublicationCardData {
  id: string;
  title: string;
  subtitle: string | null;
  issue: string | null;
  slug: string;
  status: PublicationStatus;
  publicationDate: string | null;
  language: string;
  pageCount: number | null;
  viewCount: number;
  updatedAt: string;
  uploaderName: string | null;
  collectionName: string | null;
  coverUrl: string | null;
  aspectRatio: number;
  hasPdf: boolean;
}

export const coverUrl = (publicationId: string, versionNumber: number) => `/api/publications/${publicationId}/file?kind=cover&version=${versionNumber}`;

export function toCard(publication: PublicationWithCard): PublicationCardData {
  const version = publication.currentVersion;
  return {
    id: publication.id,
    title: publication.title,
    subtitle: publication.subtitle,
    issue: publication.issue,
    slug: publication.slug,
    status: publication.status,
    publicationDate: publication.publicationDate?.toISOString() ?? null,
    language: publication.language,
    pageCount: version?.pageCount ?? null,
    viewCount: publication.viewCount,
    updatedAt: publication.updatedAt.toISOString(),
    uploaderName: publication.createdBy ? publication.createdBy.name || publication.createdBy.email : null,
    collectionName: publication.collection?.name ?? null,
    coverUrl: version?.coverKey ? coverUrl(publication.id, version.versionNumber) : null,
    aspectRatio: version?.aspectRatio ?? 0.707,
    hasPdf: Boolean(version),
  };
}

export interface LibraryFilters {
  q?: string;
  status?: string;
  collection?: string;
  year?: string;
  uploader?: string;
  language?: string;
  sort?: string;
}

export const SORTS = {
  newest: { label: 'Newest', orderBy: [{ createdAt: 'desc' }] },
  oldest: { label: 'Oldest', orderBy: [{ createdAt: 'asc' }] },
  updated: { label: 'Recently updated', orderBy: [{ updatedAt: 'desc' }] },
  views: { label: 'Most viewed', orderBy: [{ viewCount: 'desc' }, { updatedAt: 'desc' }] },
  title: { label: 'Alphabetical', orderBy: [{ title: 'asc' }, { issue: 'asc' }] },
} satisfies Record<string, { label: string; orderBy: Prisma.PublicationOrderByWithRelationInput[] }>;
export type SortKey = keyof typeof SORTS;

export function buildPublicationWhere(workspaceId: string, filters: LibraryFilters): Prisma.PublicationWhereInput {
  const and: Prisma.PublicationWhereInput[] = [{ workspaceId }];
  const q = filters.q?.trim();
  if (q) {
    const contains = { contains: q, mode: 'insensitive' as const };
    const or: Prisma.PublicationWhereInput[] = [
      { title: contains },
      { subtitle: contains },
      { issue: contains },
      { slug: contains },
      { description: contains },
      { collection: { name: contains } },
    ];
    if (/^\d{4}$/.test(q)) {
      or.push({ publicationDate: { gte: new Date(`${q}-01-01T00:00:00Z`), lt: new Date(`${Number(q) + 1}-01-01T00:00:00Z`) } });
    }
    and.push({ OR: or });
  }
  if (filters.status && (STATUSES as string[]).includes(filters.status)) {
    and.push({ status: filters.status as PublicationStatus });
  } else if (filters.status !== 'all') {
    // Archived publications are hidden unless asked for.
    and.push({ status: { not: 'ARCHIVED' } });
  }
  if (filters.collection === 'none') and.push({ collectionId: null });
  else if (filters.collection) and.push({ collectionId: filters.collection });
  if (filters.year && /^\d{4}$/.test(filters.year)) {
    and.push({ publicationDate: { gte: new Date(`${filters.year}-01-01T00:00:00Z`), lt: new Date(`${Number(filters.year) + 1}-01-01T00:00:00Z`) } });
  }
  if (filters.uploader) and.push({ createdById: filters.uploader });
  if (filters.language) and.push({ language: filters.language });
  return { AND: and };
}

export async function listPublications(workspaceId: string, filters: LibraryFilters, take = 60, skip = 0) {
  const where = buildPublicationWhere(workspaceId, filters);
  const sort = (filters.sort && filters.sort in SORTS ? filters.sort : 'newest') as SortKey;
  const [items, total] = await Promise.all([
    db.publication.findMany({ where, include: publicationCardInclude, orderBy: SORTS[sort].orderBy, take, skip }),
    db.publication.count({ where }),
  ]);
  return { items: items.map(toCard), total };
}

/** Options for the library filter dropdowns (only values that exist). */
export async function getLibraryFacets(workspaceId: string) {
  const [collections, uploaders, languages, years] = await Promise.all([
    db.collection.findMany({ where: { workspaceId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    db.user.findMany({ where: { createdPublications: { some: { workspaceId } } }, orderBy: { name: 'asc' }, select: { id: true, name: true, email: true } }),
    db.publication.findMany({ where: { workspaceId }, distinct: ['language'], select: { language: true } }),
    db.$queryRaw<{ year: number }[]>`SELECT DISTINCT EXTRACT(YEAR FROM "publicationDate")::int AS year FROM "Publication" WHERE "workspaceId" = ${workspaceId} AND "publicationDate" IS NOT NULL ORDER BY year DESC`,
  ]);
  return {
    collections,
    uploaders: uploaders.map((u) => ({ id: u.id, name: u.name || u.email })),
    languages: languages.map((l) => l.language).sort(),
    years: years.map((y) => String(y.year)),
  };
}

export async function getDashboardStats(workspaceId: string) {
  const [byStatus, views] = await Promise.all([
    db.publication.groupBy({ by: ['status'], where: { workspaceId }, _count: { _all: true } }),
    db.publication.aggregate({ where: { workspaceId }, _sum: { viewCount: true } }),
  ]);
  const count = (status: PublicationStatus) => byStatus.find((row) => row.status === status)?._count._all ?? 0;
  return {
    total: byStatus.reduce((sum, row) => sum + row._count._all, 0) - count('ARCHIVED'),
    published: count('PUBLISHED'),
    drafts: count('DRAFT'),
    archived: count('ARCHIVED'),
    views: views._sum.viewCount ?? 0,
  };
}

export async function getActivity(workspaceId: string, options: { publicationId?: string; take?: number; skip?: number; action?: string } = {}) {
  const where: Prisma.ActivityLogWhereInput = { workspaceId, ...(options.publicationId ? { publicationId: options.publicationId } : {}) };
  const [rows, total] = await Promise.all([
    db.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: options.take ?? 20,
      skip: options.skip ?? 0,
      include: { user: { select: { name: true, email: true } }, publication: { select: { title: true } } },
    }),
    db.activityLog.count({ where }),
  ]);
  const items: ActivityView[] = rows.map((row) => ({
    id: row.id,
    action: row.action,
    createdAt: row.createdAt.toISOString(),
    userName: row.user ? row.user.name || row.user.email : null,
    publicationId: row.publicationId,
    publicationTitle: row.publication?.title ?? null,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
  }));
  return { items, total };
}
