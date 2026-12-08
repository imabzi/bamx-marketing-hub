// Idempotent seed.
//  • Always: the default workspace (WORKSPACE_SLUG, default "bamx").
//  • SEED_ADMIN_EMAIL: pre-provisions that address as ADMIN (they sign in via SSO).
//  • Outside production (or SEED_DEV_DATA=true): dev users + sample collections.
// Never creates publications — those only come from real uploads.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Role } from '../src/generated/prisma/client';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const workspaceSlug = process.env.WORKSPACE_SLUG || 'bamx';
const seedDevData = process.env.NODE_ENV !== 'production' || process.env.SEED_DEV_DATA === 'true';

async function addMember(workspaceId: string, email: string, name: string | null, role: Role) {
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name },
  });
  await prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId, userId: user.id } },
    update: { role },
    create: { workspaceId, userId: user.id, role },
  });
  return user;
}

async function main() {
  const workspace = await prisma.workspace.upsert({
    where: { slug: workspaceSlug },
    update: {},
    create: { slug: workspaceSlug, name: 'BAMX' },
  });
  console.log(`[seed] workspace "${workspace.name}" (${workspace.slug})`);

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail) {
    await addMember(workspace.id, adminEmail, null, 'ADMIN');
    console.log(`[seed] admin ${adminEmail}`);
  }

  if (!seedDevData) return;

  await addMember(workspace.id, 'ayub@dev.bamx.local', 'Ayub', 'ADMIN');
  await addMember(workspace.id, 'zahra@dev.bamx.local', 'Zahra', 'EDITOR');
  await addMember(workspace.id, 'viewer@dev.bamx.local', 'Read-only Viewer', 'VIEWER');
  console.log('[seed] dev users: ayub (ADMIN), zahra (EDITOR), viewer (VIEWER)');

  for (const collection of [
    { slug: 'horizon', name: 'BAMX Horizon', description: 'The BAMX magazine.' },
    { slug: 'insider', name: 'BAMX Insider', description: 'Internal newsletter.' },
  ]) {
    await prisma.collection.upsert({
      where: { workspaceId_slug: { workspaceId: workspace.id, slug: collection.slug } },
      update: {},
      create: { ...collection, workspaceId: workspace.id },
    });
  }
  console.log('[seed] sample collections: BAMX Horizon, BAMX Insider');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
