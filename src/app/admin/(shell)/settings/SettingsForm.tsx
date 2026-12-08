'use client';

import { ImageUp, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import adminStyles from '@/app/admin/admin.module.css';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Switch } from '@/components/ui/Field';
import { Card, CardHeader } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import { apiRequest, type ClientApiError } from '@/lib/clientApi';
import { LANGUAGES, ROLE_LABEL, ROLES, type Role } from '@/lib/domain';
import styles from './settings.module.css';

interface Values {
  name: string;
  publicBaseUrl: string;
  defaultAllowDownload: boolean;
  defaultListed: boolean;
  defaultLanguage: string;
  analyticsEnabled: boolean;
  accentColor: string;
  viewerBackground: string;
  allowedEmailDomains: string;
  autoJoinRole: Role;
}

interface Props {
  initial: Values;
  hasLogo: boolean;
  envPublicBaseUrl: string;
  system: { storage: string; microsoft: boolean; devAuth: boolean; maxUploadMb: number; workspaceSlug: string };
}

function LogoUploader({ hasLogo }: { hasLogo: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const response = await fetch('/api/settings/logo', { method: 'POST', body: file });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error?.message ?? 'Upload failed.');
      toast.success('Logo updated');
      setVersion((v) => v + 1);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/settings/logo', { method: 'DELETE' });
      toast.success('Logo removed');
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.logoRow}>
      <div className={styles.logoPreview}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {hasLogo ? <img src={`/api/public/logo?v=${version}`} alt="Current logo" /> : <span>No logo</span>}
      </div>
      <div className={adminStyles.row}>
        <Button size="sm" icon={<ImageUp />} loading={busy} onClick={() => inputRef.current?.click()}>{hasLogo ? 'Replace logo' : 'Upload logo'}</Button>
        {hasLogo && <Button size="sm" variant="dangerGhost" icon={<Trash2 />} disabled={busy} onClick={remove}>Remove</Button>}
        <input ref={inputRef} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
      </div>
      <p className={adminStyles.muted} style={{ fontSize: 12 }}>PNG, JPEG or WebP, up to 2 MB. Shown on the public viewer and directory.</p>
    </div>
  );
}

export function SettingsForm({ initial, hasLogo, envPublicBaseUrl, system }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ClientApiError | null>(null);
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((current) => ({ ...current, [key]: value }));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/settings', {
        method: 'PATCH',
        json: {
          ...values,
          publicBaseUrl: values.publicBaseUrl || null,
          allowedEmailDomains: values.allowedEmailDomains.split(/[\s,;]+/).map((d) => d.trim().replace(/^@/, '')).filter(Boolean),
        },
      });
      toast.success('Settings saved');
      router.refresh();
    } catch (caught) {
      setError(caught as ClientApiError);
      toast.error((caught as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (field: string) => (error?.field?.startsWith(field) ? error.message : null);

  return (
    <form
      className={styles.layout}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className={adminStyles.stack}>
        <Card>
          <CardHeader title="Workspace" />
          <div className={styles.section}>
            <Field label="Workspace name" error={fieldError('name')}>
              {(props) => <Input {...props} value={values.name} maxLength={120} onChange={(event) => set('name', event.target.value)} />}
            </Field>
            <Field label="Public base URL" optional error={fieldError('publicBaseUrl')} hint={`Used for public links and QR codes. Default: ${envPublicBaseUrl}`}>
              {(props) => <Input {...props} type="url" placeholder="https://publications.bamx.com" value={values.publicBaseUrl} onChange={(event) => set('publicBaseUrl', event.target.value)} />}
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Publication defaults" />
          <div className={styles.section}>
            <Field label="Default language">
              {(props) => (
                <Select {...props} value={values.defaultLanguage} onChange={(event) => set('defaultLanguage', event.target.value)}>
                  {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </Select>
              )}
            </Field>
            <Switch label="Allow public PDF download by default" checked={values.defaultAllowDownload} onChange={(checked) => set('defaultAllowDownload', checked)} />
            <Switch label="List new publications in the public directory" description="Default visibility in the directory at /. Unlisted publications are still reachable by link." checked={values.defaultListed} onChange={(checked) => set('defaultListed', checked)} />
            <Switch label="Analytics enabled" description="First-party, cookie-free reading statistics. No IP addresses are stored." checked={values.analyticsEnabled} onChange={(checked) => set('analyticsEnabled', checked)} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Brand & viewer" />
          <div className={styles.section}>
            <LogoUploader hasLogo={hasLogo} />
            <div className={adminStyles.formGrid}>
              <Field label="Accent colour" error={fieldError('accentColor')}>
                {(props) => (
                  <div className={styles.colorRow}>
                    <input type="color" aria-label="Pick accent colour" value={values.accentColor} onChange={(event) => set('accentColor', event.target.value)} />
                    <Input {...props} value={values.accentColor} maxLength={7} onChange={(event) => set('accentColor', event.target.value)} />
                  </div>
                )}
              </Field>
              <Field label="Viewer background" error={fieldError('viewerBackground')}>
                {(props) => (
                  <div className={styles.colorRow}>
                    <input type="color" aria-label="Pick viewer background" value={values.viewerBackground} onChange={(event) => set('viewerBackground', event.target.value)} />
                    <Input {...props} value={values.viewerBackground} maxLength={7} onChange={(event) => set('viewerBackground', event.target.value)} />
                  </div>
                )}
              </Field>
            </div>
            <div className={styles.swatch} style={{ background: values.viewerBackground }} aria-hidden="true">
              <span style={{ color: values.accentColor }}>Viewer preview</span>
              <span className={styles.swatchPage} />
              <span className={styles.swatchPage} />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Single sign-on access" />
          <div className={styles.section}>
            <Field label="Auto-join e-mail domains" optional error={fieldError('allowedEmailDomains')} hint="People who sign in with Microsoft from these domains join automatically. Leave empty to allow only members added under Users & Access.">
              {(props) => <Input {...props} placeholder="bamx.com, bamx.ae" value={values.allowedEmailDomains} onChange={(event) => set('allowedEmailDomains', event.target.value)} />}
            </Field>
            <Field label="Role for auto-joined users" hint="Viewer is the safe default; promote people under Users & Access.">
              {(props) => (
                <Select {...props} value={values.autoJoinRole} onChange={(event) => set('autoJoinRole', event.target.value as Role)}>
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </Select>
              )}
            </Field>
          </div>
        </Card>

        <div className={styles.actions}>
          <Button type="submit" variant="primary" loading={saving}>Save settings</Button>
        </div>
      </div>

      <aside>
        <Card>
          <CardHeader title="System" />
          <dl className={styles.system}>
            <div><dt>Workspace ID</dt><dd className={adminStyles.mono}>{system.workspaceSlug}</dd></div>
            <div><dt>Storage</dt><dd>{system.storage}</dd></div>
            <div><dt>Microsoft SSO</dt><dd>{system.microsoft ? <Badge tone="success">Configured</Badge> : <Badge tone="warning">Not configured</Badge>}</dd></div>
            <div><dt>Development sign-in</dt><dd>{system.devAuth ? <Badge tone="warning">On (dev only)</Badge> : <Badge>Off</Badge>}</dd></div>
            <div><dt>Max upload</dt><dd>{system.maxUploadMb} MB</dd></div>
          </dl>
          <p className={styles.systemNote}>These are set through environment variables by IT. See README-DEPLOYMENT.md.</p>
        </Card>
      </aside>
    </form>
  );
}
