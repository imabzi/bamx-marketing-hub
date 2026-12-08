// Read access for the public (unauthenticated) site. Only PUBLISHED
// publications with a PDF are ever returned.
import { cache } from 'react';
import { db } from './db';
import { env } from './env';

export const getPublicWorkspace = cache(() => db.workspace.findUnique({ where: { slug: env.workspaceSlug } }));

export const getPublishedPublication = cache(async (slug: string) => {
  const workspace = await getPublicWorkspace();
  if (!workspace) return null;
  const publication = await db.publication.findFirst({
    where: { workspaceId: workspace.id, slug, status: 'PUBLISHED', currentVersionId: { not: null } },
    include: { currentVersion: true, collection: { select: { name: true } } },
  });
  if (!publication?.currentVersion) return null;
  return { workspace, publication, version: publication.currentVersion };
});

/** Public base for links and QR codes: workspace setting → PUBLIC_BASE_URL → APP_URL. */
export function publicBaseUrl(workspace: { publicBaseUrl: string | null } | null) {
  return workspace?.publicBaseUrl || env.publicBaseUrl;
}
