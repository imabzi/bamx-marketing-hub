// Permanently deletes publications by slug — the same steps as Admin ›
// Publication › Delete (database rows incl. versions/analytics, storage objects,
// an activity-log entry). Dry run unless --confirm DELETE is given.
// Take a backup first (scripts/db-backup.mjs + scripts/blob-backup.mjs).
//
//   npx tsx scripts/delete-publications.ts --as you@company.com slug-one slug-two
//   npx tsx scripts/delete-publications.ts --as you@company.com --confirm DELETE slug-one slug-two
//   npx tsx --env-file=prod.env scripts/delete-publications.ts …   (another environment)
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';

if (existsSync('.env')) process.loadEnvFile('.env'); // never overrides variables that are already set

const { values: args, positionals: slugs } = parseArgs({
  allowPositionals: true,
  options: { as: { type: 'string' }, confirm: { type: 'string' } },
});

async function main() {
  if (!args.as || slugs.length === 0) throw new Error('Usage: --as <member e-mail> [--confirm DELETE] <slug>…');
  const { db } = await import('../src/lib/db');
  const { storage, storageKeys } = await import('../src/lib/storage');
  const { logActivity } = await import('../src/lib/activity');

  const workspace = await db.workspace.findFirstOrThrow({ where: { slug: process.env.WORKSPACE_SLUG || 'bamx' } });
  const member = await db.workspaceMember.findFirst({ where: { workspaceId: workspace.id, user: { email: args.as.trim().toLowerCase() } } });
  if (!member) throw new Error(`${args.as} is not a member of the workspace`);

  const publications = await db.publication.findMany({
    where: { workspaceId: workspace.id, slug: { in: slugs } },
    include: { versions: { select: { versionNumber: true, fileName: true, fileSize: true } }, _count: { select: { analytics: true } } },
  });
  const missing = slugs.filter((slug) => !publications.some((p) => p.slug === slug));
  if (missing.length) throw new Error(`not found: ${missing.join(', ')} — nothing deleted`);

  console.log(`[delete] storage: ${storage.name}`);
  for (const p of publications) {
    console.log(`  ${p.slug} · "${p.title}"${p.issue ? ` (${p.issue})` : ''} · ${p.status} · ${p.versions.length} version(s): ${p.versions.map((v) => `v${v.versionNumber} ${v.fileName} ${v.fileSize} B`).join(', ')} · ${p._count.analytics} analytics events`);
  }
  if (args.confirm !== 'DELETE') {
    console.log('[delete] dry run — add --confirm DELETE to delete these publications.');
    return;
  }

  for (const p of publications) {
    await db.$transaction(async (tx) => {
      await tx.publication.update({ where: { id: p.id }, data: { currentVersionId: null } });
      await tx.publication.delete({ where: { id: p.id } });
      await logActivity({ workspaceId: workspace.id, userId: member.userId, action: 'PUBLICATION_DELETED', metadata: { title: p.title, slug: p.slug } }, tx);
    });
    await storage.deletePrefix(storageKeys.publication(workspace.id, p.id));
    console.log(`[delete] deleted ${p.slug}`);
  }
  await db.$disconnect();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error('[delete] failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
