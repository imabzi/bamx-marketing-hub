// Imports a (large) PDF as a new publication from the command line, using the
// app's own PDF inspection, storage driver and database client — the same
// result as the admin "New publication" wizard, without the browser upload
// limits (Vercel functions accept at most 4.5 MB per request and the wizard
// processes the PDF inside a function).
//
// Uses the storage/database configured in the environment (.env locally; pass
// --env-file to target another environment, e.g. a `vercel env pull` file):
//
//   npx tsx scripts/import-publication.ts --file imports/magazines/OCTOBER.pdf \
//     --title "BAMX Horizon — October 2026" --issue "October 2026" --date 2026-10-01 \
//     --collection horizon --slug horizon-october-2026 --as you@company.com --publish
//
//   npx tsx --env-file=prod.env scripts/import-publication.ts …   (production)
//
// Options: --subtitle, --description, --language (default en), --unlisted,
// --download (allow public PDF download), --dry-run (inspect only, nothing is
// written), --cover-out <file.jpg> (also save the generated cover locally).
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

if (existsSync('.env')) process.loadEnvFile('.env'); // never overrides variables that are already set

const { values: args } = parseArgs({
  options: {
    file: { type: 'string' },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    issue: { type: 'string' },
    description: { type: 'string' },
    date: { type: 'string' },
    collection: { type: 'string' },
    slug: { type: 'string' },
    language: { type: 'string', default: 'en' },
    as: { type: 'string' },
    publish: { type: 'boolean', default: false },
    unlisted: { type: 'boolean', default: false },
    download: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    'cover-out': { type: 'string' },
  },
});

function fail(message: string): never {
  console.error(`[import] ${message}`);
  process.exit(1);
}

async function sha256Of(file: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

async function main() {
  if (!args.file) fail('--file is required');
  const file = path.resolve(args.file);
  if (!existsSync(file)) fail(`file not found: ${file}`);
  const size = statSync(file).size;

  const { inspectPdf, looksLikePdf } = await import('../src/lib/pdfInspect');
  const data = await readFile(file);
  if (!looksLikePdf(data.subarray(0, 1024))) fail('not a PDF');
  const sha256 = await sha256Of(file);
  console.log(`[import] ${path.basename(file)}: ${(size / 1024 / 1024).toFixed(1)} MB, sha256 ${sha256.slice(0, 16)}…`);
  const inspection = await inspectPdf(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), { cover: true });
  console.log(
    `[import] ${inspection.pageCount} pages, ${Math.round(inspection.pageWidth)}×${Math.round(inspection.pageHeight)} pt` +
      `${inspection.mixedPageSizes ? ' (mixed page sizes)' : ''}, cover ${inspection.cover ? `${(inspection.cover.length / 1024).toFixed(0)} KB` : 'FAILED'}`,
  );
  if (args['cover-out'] && inspection.cover) writeFileSync(args['cover-out'], inspection.cover);
  if (args['dry-run']) return;

  if (!args.title || !args.slug || !args.as) fail('--title, --slug and --as are required');
  const { slugSchema } = await import('../src/lib/validation');
  const slug = slugSchema.parse(args.slug);
  const publicationDate = args.date ? new Date(`${args.date}T00:00:00Z`) : null;
  if (publicationDate && Number.isNaN(publicationDate.getTime())) fail('--date must be YYYY-MM-DD');

  const { db } = await import('../src/lib/db');
  const { storage, storageKeys } = await import('../src/lib/storage');
  const { logActivity } = await import('../src/lib/activity');
  console.log(`[import] storage: ${storage.name}`);

  const workspace = await db.workspace.findFirst({ where: { slug: process.env.WORKSPACE_SLUG || 'bamx' } });
  if (!workspace) fail('workspace not found');
  const member = await db.workspaceMember.findFirst({
    where: { workspaceId: workspace.id, user: { email: args.as.trim().toLowerCase() } },
    include: { user: true },
  });
  if (!member) fail(`${args.as} is not a member of the workspace`);
  if (await db.publication.findFirst({ where: { workspaceId: workspace.id, slug }, select: { id: true } })) fail(`slug "${slug}" is already used`);
  let collectionId: string | null = null;
  if (args.collection) {
    const collection = await db.collection.findFirst({
      where: { workspaceId: workspace.id, OR: [{ slug: args.collection }, { name: args.collection }] },
    });
    if (!collection) fail(`collection "${args.collection}" not found`);
    collectionId = collection.id;
  }

  const userId = member.userId;
  const publication = await db.publication.create({
    data: {
      workspaceId: workspace.id,
      collectionId,
      title: args.title.trim(),
      subtitle: args.subtitle?.trim() || null,
      issue: args.issue?.trim() || null,
      description: args.description?.trim() || null,
      publicationDate,
      language: args.language!,
      slug,
      listed: !args.unlisted,
      allowDownload: args.download,
      createdById: userId,
      updatedById: userId,
    },
  });

  const storageKey = storageKeys.version(workspace.id, publication.id, 1);
  const coverKey = inspection.cover ? storageKeys.versionCover(workspace.id, publication.id, 1) : null;
  try {
    console.log(`[import] uploading PDF to ${storage.name}…`);
    await storage.put(storageKey, createReadStream(file), { contentType: 'application/pdf', size });
    if (coverKey && inspection.cover) await storage.put(coverKey, inspection.cover, { contentType: 'image/jpeg', size: inspection.cover.length });
    const stored = await storage.size(storageKey);
    if (stored !== size) throw new Error(`stored size ${stored} does not match ${size}`);

    await db.$transaction(async (tx) => {
      const version = await tx.publicationVersion.create({
        data: {
          publicationId: publication.id,
          versionNumber: 1,
          storageKey,
          coverKey,
          fileName: path.basename(file),
          fileSize: size,
          sha256,
          pageCount: inspection.pageCount,
          pageWidth: inspection.pageWidth,
          pageHeight: inspection.pageHeight,
          aspectRatio: inspection.aspectRatio,
          mixedPageSizes: inspection.mixedPageSizes,
          uploadedById: userId,
        },
      });
      await tx.publication.update({
        where: { id: publication.id },
        data: { currentVersionId: version.id, ...(args.publish ? { status: 'PUBLISHED', publishedAt: new Date() } : {}) },
      });
      const base = { workspaceId: workspace.id, userId, publicationId: publication.id };
      await logActivity({ ...base, action: 'PUBLICATION_CREATED', metadata: { title: publication.title } }, tx);
      await logActivity({ ...base, action: 'PDF_UPLOADED', metadata: { title: publication.title, versionNumber: 1, pageCount: inspection.pageCount, fileName: path.basename(file) } }, tx);
      if (args.publish) await logActivity({ ...base, action: 'PUBLICATION_PUBLISHED', metadata: { title: publication.title } }, tx);
    });
  } catch (error) {
    await storage.deletePrefix(storageKeys.publication(workspace.id, publication.id)).catch(() => undefined);
    await db.publication.delete({ where: { id: publication.id } }).catch(() => undefined);
    throw error;
  }
  console.log(`[import] created ${args.publish ? 'PUBLISHED' : 'DRAFT'} publication ${publication.id} → /publications/${slug}`);
  await db.$disconnect();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error('[import] failed:', error);
    process.exit(1);
  },
);
