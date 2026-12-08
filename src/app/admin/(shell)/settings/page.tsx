import type { Metadata } from 'next';
import styles from '@/app/admin/admin.module.css';
import { env, microsoftAuthConfigured } from '@/lib/env';
import { getWorkspace, requirePagePermission } from '@/lib/session';
import { SettingsForm } from './SettingsForm';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requirePagePermission('settings.manage');
  const workspace = await getWorkspace();

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Workspace</span>
          <h1 className={styles.pageTitle}>Settings</h1>
        </div>
      </header>
      <SettingsForm
        initial={{
          name: workspace.name,
          publicBaseUrl: workspace.publicBaseUrl ?? '',
          defaultAllowDownload: workspace.defaultAllowDownload,
          defaultListed: workspace.defaultListed,
          defaultLanguage: workspace.defaultLanguage,
          analyticsEnabled: workspace.analyticsEnabled,
          accentColor: workspace.accentColor,
          viewerBackground: workspace.viewerBackground,
          allowedEmailDomains: workspace.allowedEmailDomains.join(', '),
          autoJoinRole: workspace.autoJoinRole,
        }}
        hasLogo={Boolean(workspace.logoStorageKey)}
        envPublicBaseUrl={env.publicBaseUrl}
        system={{
          storage: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
          microsoft: microsoftAuthConfigured,
          devAuth: env.devAuthEnabled,
          maxUploadMb: Math.round(env.maxUploadBytes / 1024 / 1024),
          workspaceSlug: workspace.slug,
        }}
      />
    </>
  );
}
