// Receives viewer analytics (sent with navigator.sendBeacon). Always answers
// 204 so tracking can never break the reading experience.
import { z } from 'zod';
import { deviceTypeFromUserAgent, referrerHost } from '@/lib/analytics';
import { db } from '@/lib/db';
import { getPublishedPublication } from '@/lib/publicData';

export const runtime = 'nodejs';

const eventSchema = z.object({
  slug: z.string().max(100),
  sessionId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  events: z
    .array(
      z.object({
        type: z.enum(['VIEW', 'PAGE_VIEW', 'PAGE_TURN']),
        page: z.number().int().min(1).max(100_000).optional(),
      }),
    )
    .min(1)
    .max(50),
  referrer: z.string().max(500).nullish(),
});

const noContent = () => new Response(null, { status: 204 });

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 10_000) return noContent();
    const parsed = eventSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return noContent();
    const { slug, sessionId, events, referrer } = parsed.data;

    const found = await getPublishedPublication(slug);
    if (!found || !found.workspace.analyticsEnabled) return noContent();
    const { publication, version } = found;

    const deviceType = deviceTypeFromUserAgent(request.headers.get('user-agent'));
    // Country only if a trusted reverse proxy / CDN provides it (no IP lookups here).
    const country = (request.headers.get('cf-ipcountry') ?? request.headers.get('x-country-code'))?.slice(0, 2).toUpperCase() || null;
    const ref = referrerHost(referrer ?? null, request.headers.get('host'));

    const rows = events
      .filter((event) => event.type !== 'PAGE_VIEW' || (event.page && event.page <= version.pageCount))
      .map((event) => ({
        publicationId: publication.id,
        versionNumber: version.versionNumber,
        eventType: event.type,
        sessionId,
        pageNumber: event.page ?? null,
        deviceType,
        country,
        referrer: event.type === 'VIEW' ? ref : null,
      }));
    if (rows.length === 0) return noContent();

    const viewCount = rows.filter((row) => row.eventType === 'VIEW').length;
    await db.$transaction([
      db.analyticsEvent.createMany({ data: rows }),
      ...(viewCount ? [db.publication.update({ where: { id: publication.id }, data: { viewCount: { increment: viewCount } } })] : []),
    ]);
  } catch (error) {
    console.warn('[analytics] event rejected', error instanceof Error ? error.message : error);
  }
  return noContent();
}
