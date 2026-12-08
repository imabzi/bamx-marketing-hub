import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { SLUG_MAX, SLUG_PATTERN, slugify } from '@/lib/domain';
import { route } from '@/lib/http';
import { apiMember } from '@/lib/session';

export const runtime = 'nodejs';

/** Live slug availability for the publication forms. */
export const GET = route(async (request) => {
  const member = await apiMember('publication.view');
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase();
  const excludeId = url.searchParams.get('excludeId') ?? undefined;

  if (!slug || slug.length > SLUG_MAX || !SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ valid: false, available: false, suggestion: slugify(slug) || null });
  }

  const taken = await db.publication.findMany({
    where: { workspaceId: member.workspaceId, slug: { startsWith: slug }, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    select: { slug: true },
  });
  const used = new Set(taken.map((p) => p.slug));
  if (!used.has(slug)) return NextResponse.json({ valid: true, available: true, suggestion: null });

  let n = 2;
  while (used.has(`${slug}-${n}`)) n += 1;
  return NextResponse.json({ valid: true, available: false, suggestion: `${slug}-${n}`.slice(0, SLUG_MAX) });
});
