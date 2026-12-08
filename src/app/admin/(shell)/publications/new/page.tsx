import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { publicBaseUrl } from '@/lib/publicData';
import { getWorkspace, requirePagePermission } from '@/lib/session';
import { NewPublicationWizard } from './NewPublicationWizard';

export const metadata: Metadata = { title: 'New publication' };

export default async function NewPublicationPage() {
  const member = await requirePagePermission('publication.create');
  const workspace = await getWorkspace();
  const collections = await db.collection.findMany({ where: { workspaceId: member.workspaceId }, orderBy: { name: 'asc' }, select: { id: true, name: true } });

  return (
    <NewPublicationWizard
      collections={collections}
      maxBytes={env.maxUploadBytes}
      publicBaseUrl={publicBaseUrl(workspace)}
      canPublish={member.permissions['publication.publish']}
      defaults={{ language: workspace.defaultLanguage, allowDownload: workspace.defaultAllowDownload, listed: workspace.defaultListed }}
    />
  );
}
