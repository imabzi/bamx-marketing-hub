// First-party, privacy-friendly analytics: anonymous per-tab session ids,
// no cookies, no IP addresses stored.
import { Prisma } from '@/generated/prisma/client';
import { db } from './db';

export function deviceTypeFromUserAgent(userAgent: string | null) {
  const ua = (userAgent ?? '').toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(ua)) return 'tablet';
  if (/mobi|iphone|android/.test(ua)) return 'mobile';
  return 'desktop';
}

export function referrerHost(referrer: string | null, ownHost: string | null) {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).host.toLowerCase();
    return host && host !== ownHost ? host.slice(0, 120) : null;
  } catch {
    return null;
  }
}

export interface AnalyticsSummary {
  views: number;
  sessions: number;
  pageTurns: number;
  avgPagesViewed: number;
  completionRate: number;
}

const EMPTY: AnalyticsSummary = { views: 0, sessions: 0, pageTurns: 0, avgPagesViewed: 0, completionRate: 0 };

/**
 * Summary for one publication, or for the whole workspace when no id is given.
 * Completion = sessions that saw the last page of the version they were reading.
 */
export async function getAnalyticsSummary(workspaceId: string, publicationId?: string): Promise<AnalyticsSummary> {
  const scope = publicationId ? Prisma.sql`AND e."publicationId" = ${publicationId}` : Prisma.empty;
  const rows = await db.$queryRaw<
    { views: bigint; sessions: bigint; page_turns: bigint; distinct_pages: bigint; completed: bigint }[]
  >(Prisma.sql`
    WITH ev AS (
      SELECT e.* FROM "AnalyticsEvent" e
      JOIN "Publication" p ON p.id = e."publicationId"
      WHERE p."workspaceId" = ${workspaceId} ${scope}
    ),
    last_pages AS (
      SELECT v."publicationId", v."versionNumber", v."pageCount" FROM "PublicationVersion" v
    )
    SELECT
      (SELECT COUNT(*) FROM ev WHERE "eventType" = 'VIEW') AS views,
      (SELECT COUNT(DISTINCT ("publicationId", "sessionId")) FROM ev WHERE "eventType" = 'VIEW') AS sessions,
      (SELECT COUNT(*) FROM ev WHERE "eventType" = 'PAGE_TURN') AS page_turns,
      (SELECT COUNT(DISTINCT ("publicationId", "sessionId", "pageNumber")) FROM ev WHERE "eventType" = 'PAGE_VIEW') AS distinct_pages,
      (SELECT COUNT(DISTINCT (ev."publicationId", ev."sessionId")) FROM ev
         JOIN last_pages lp ON lp."publicationId" = ev."publicationId" AND lp."versionNumber" = ev."versionNumber"
        WHERE ev."eventType" = 'PAGE_VIEW' AND ev."pageNumber" = lp."pageCount") AS completed
  `);
  const row = rows[0];
  if (!row) return EMPTY;
  const sessions = Number(row.sessions);
  return {
    views: Number(row.views),
    sessions,
    pageTurns: Number(row.page_turns),
    avgPagesViewed: sessions ? Number(row.distinct_pages) / sessions : 0,
    completionRate: sessions ? Math.min(1, Number(row.completed) / sessions) : 0,
  };
}

/** Distinct sessions that viewed each page (for "most viewed pages"). */
export async function getPageViewCounts(publicationId: string, versionNumber: number) {
  const rows = await db.$queryRaw<{ page: number; sessions: bigint }[]>(Prisma.sql`
    SELECT "pageNumber" AS page, COUNT(DISTINCT "sessionId") AS sessions
    FROM "AnalyticsEvent"
    WHERE "publicationId" = ${publicationId} AND "versionNumber" = ${versionNumber} AND "eventType" = 'PAGE_VIEW'
    GROUP BY "pageNumber" ORDER BY "pageNumber"
  `);
  return rows.map((r) => ({ page: Number(r.page), sessions: Number(r.sessions) }));
}

export async function getDeviceBreakdown(publicationId: string) {
  const rows = await db.analyticsEvent.groupBy({
    by: ['deviceType'],
    where: { publicationId, eventType: 'VIEW' },
    _count: { _all: true },
  });
  return rows.map((r) => ({ device: r.deviceType ?? 'unknown', views: r._count._all })).sort((a, b) => b.views - a.views);
}
