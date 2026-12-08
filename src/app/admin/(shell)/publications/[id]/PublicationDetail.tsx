'use client';

import { ArrowLeft, Copy, Download, ExternalLink, Eye, FilePen, MoreHorizontal, QrCode, RefreshCw, RotateCcw, Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import adminStyles from '@/app/admin/admin.module.css';
import { useShell } from '@/app/admin/AdminShell';
import { ActivityFeed } from '@/components/publications/ActivityFeed';
import { PdfUploadField } from '@/components/publications/PdfUploadField';
import { PublicationForm, toPayload, validatePublicationForm, type FormErrors, type PublicationFormValues } from '@/components/publications/PublicationForm';
import { usePublicationActions } from '@/components/publications/usePublicationActions';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button, ButtonLink, IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Menu } from '@/components/ui/Menu';
import { Card, CardHeader, TableWrap } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import type { ActivityView } from '@/lib/activityText';
import type { AnalyticsSummary } from '@/lib/analytics';
import { apiRequest, type ClientApiError, type UploadedPdf } from '@/lib/clientApi';
import { describePageSize, formatBytes, formatDate, formatDateTime, languageLabel, publicPath, type PublicationStatus } from '@/lib/domain';
import styles from './detail.module.css';

export interface DetailData {
  id: string;
  title: string;
  subtitle: string | null;
  issue: string | null;
  slug: string;
  status: PublicationStatus;
  description: string | null;
  language: string;
  publicationDate: string | null;
  collectionId: string | null;
  collectionName: string | null;
  allowDownload: boolean;
  listed: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  viewCount: number;
  coverUrl: string | null;
  current: { versionNumber: number; pageCount: number; pageWidth: number; pageHeight: number; aspectRatio: number; fileSize: number; fileName: string; mixedPageSizes: boolean } | null;
  versions: { id: string; versionNumber: number; fileName: string; fileSize: number; pageCount: number; pageWidth: number; pageHeight: number; uploadedBy: string | null; createdAt: string; isCurrent: boolean }[];
}

interface Props {
  publication: DetailData;
  activity: ActivityView[];
  analytics: AnalyticsSummary | null;
  pageViews: { page: number; sessions: number }[];
  devices: { device: string; views: number }[];
  collections: { id: string; name: string }[];
  publicBaseUrl: string;
  maxBytes: number;
  openEdit: boolean;
  openReplace: boolean;
}

const toFormValues = (p: DetailData): PublicationFormValues => ({
  title: p.title,
  subtitle: p.subtitle ?? '',
  issue: p.issue ?? '',
  collectionId: p.collectionId ?? '',
  publicationDate: p.publicationDate ?? '',
  language: p.language,
  description: p.description ?? '',
  slug: p.slug,
  allowDownload: p.allowDownload,
  listed: p.listed,
});

function EditDialog({ open, onClose, publication, collections, publicBaseUrl }: { open: boolean; onClose: () => void; publication: DetailData; collections: Props['collections']; publicBaseUrl: string }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(() => toFormValues(publication));
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  // Start from the saved values each time the dialog opens (or the data refreshes while open).
  const [synced, setSynced] = useState({ open, publication });
  if (synced.open !== open || synced.publication !== publication) {
    setSynced({ open, publication });
    if (open) {
      setValues(toFormValues(publication));
      setErrors({});
    }
  }

  const save = async () => {
    const found = validatePublicationForm(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const result = await apiRequest<{ changed: string[] }>(`/api/publications/${publication.id}`, { method: 'PATCH', json: toPayload(values) });
      toast.success(result.changed.length ? 'Changes saved' : 'No changes to save');
      onClose();
      router.refresh();
    } catch (error) {
      const apiError = error as ClientApiError;
      if (apiError.code === 'slug_taken') setErrors({ slug: apiError.message });
      else toast.error(apiError.message);
    } finally {
      setSaving(false);
    }
  };

  const slugChangedWhilePublic = publication.status === 'PUBLISHED' && values.slug !== publication.slug;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={saving}
      wide
      title="Edit details"
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>Save changes</Button>
        </>
      }
    >
      <PublicationForm
        values={values}
        onChange={setValues}
        errors={errors}
        collections={collections}
        publicBaseUrl={publicBaseUrl}
        publicationId={publication.id}
        slugWarning={slugChangedWhilePublic ? '⚠ Changing the slug breaks links, QR codes and shares that already use the old URL.' : undefined}
      />
    </Dialog>
  );
}

function ReplaceDialog({ open, onClose, publication, maxBytes }: { open: boolean; onClose: () => void; publication: DetailData; maxBytes: number }) {
  const router = useRouter();
  const toast = useToast();
  const [upload, setUpload] = useState<UploadedPdf | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Each time the dialog opens it starts without a staged upload.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setUpload(null);
  }

  const replace = async () => {
    if (!upload) return;
    setSaving(true);
    try {
      const result = await apiRequest<{ version: { versionNumber: number } }>(`/api/publications/${publication.id}/versions`, { json: { uploadId: upload.id } });
      toast.success(`PDF replaced — version ${result.version.versionNumber} is now live at the same URL`);
      onClose();
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={uploading || saving}
      wide
      title="Replace PDF"
      description={
        <>
          The new file becomes version {(publication.versions[0]?.versionNumber ?? 0) + 1}. The public URL <strong>{publicPath(publication.slug)}</strong> stays the same, and earlier versions are kept.
        </>
      }
      footer={
        <>
          <Button onClick={onClose} disabled={uploading || saving}>Cancel</Button>
          <Button variant="primary" icon={<RefreshCw />} disabled={!upload || uploading} loading={saving} onClick={replace}>Replace PDF</Button>
        </>
      }
    >
      <PdfUploadField maxBytes={maxBytes} uploaded={upload} onUploaded={setUpload} onBusyChange={setUploading} />
      {upload && publication.current && upload.pageCount !== publication.current.pageCount && (
        <p className={styles.warning}>The new PDF has {upload.pageCount} pages; the current version has {publication.current.pageCount}.</p>
      )}
    </Dialog>
  );
}

function VersionRestoreButton({ publicationId, version }: { publicationId: string; version: { id: string; versionNumber: number } }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const restore = async () => {
    setBusy(true);
    try {
      await apiRequest(`/api/publications/${publicationId}/versions/${version.id}/restore`, { method: 'POST' });
      toast.success(`Version ${version.versionNumber} restored`);
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button size="sm" icon={<RotateCcw />} onClick={() => setOpen(true)}>Restore</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={busy}
        title={`Restore version ${version.versionNumber}?`}
        description="It becomes the current PDF at the same public URL. No version is deleted — you can switch back at any time."
        footer={
          <>
            <Button onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={restore}>Restore version {version.versionNumber}</Button>
          </>
        }
      />
    </>
  );
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

export function PublicationDetail({ publication, activity, analytics, pageViews, devices, collections, publicBaseUrl, maxBytes, openEdit, openReplace }: Props) {
  const { permissions } = useShell();
  const router = useRouter();
  const pathname = usePathname();
  const [editOpen, setEditOpen] = useState(openEdit && permissions['publication.edit']);
  const [replaceOpen, setReplaceOpen] = useState(openReplace && permissions['publication.replacePdf']);
  const actions = usePublicationActions({ ...publication, hasPdf: Boolean(publication.current) }, { onDeleted: () => router.push('/admin/publications') });
  const isPublished = publication.status === 'PUBLISHED';
  const publicUrl = `${publicBaseUrl}${publicPath(publication.slug)}`;

  // Drop ?edit=1 / ?replace=1 from the URL once handled.
  useEffect(() => {
    if (openEdit || openReplace) router.replace(pathname, { scroll: false });
  }, [openEdit, openReplace, pathname, router]);

  const maxPageViews = Math.max(1, ...pageViews.map((p) => p.sessions));

  return (
    <>
      <Link href="/admin/publications" className={styles.back}><ArrowLeft aria-hidden="true" /> Publications</Link>

      <div className={styles.layout}>
        <aside className={styles.aside}>
          <div className={styles.cover} style={{ aspectRatio: String(publication.current?.aspectRatio ?? 0.707) }}>
            {publication.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={publication.coverUrl} alt={`Cover of ${publication.title}`} />
            ) : (
              <span className={styles.noCover}>{publication.current ? 'No cover preview' : 'No PDF uploaded'}</span>
            )}
          </div>
          {publication.current && (
            <ButtonLink href={`/admin/publications/${publication.id}/preview`} variant="primary" icon={<Eye aria-hidden="true" />} className={styles.fullWidth}>
              Preview flipbook
            </ButtonLink>
          )}
          <dl className={styles.facts}>
            <div><dt>Pages</dt><dd>{publication.current?.pageCount ?? '—'}</dd></div>
            <div><dt>Page size</dt><dd>{publication.current ? describePageSize(publication.current.pageWidth, publication.current.pageHeight) : '—'}</dd></div>
            <div><dt>File size</dt><dd>{publication.current ? formatBytes(publication.current.fileSize) : '—'}</dd></div>
            <div><dt>Current version</dt><dd>{publication.current ? `v${publication.current.versionNumber}` : '—'}</dd></div>
          </dl>
        </aside>

        <div className={styles.mainCol}>
          <header className={styles.header}>
            <div className={styles.headerText}>
              <div className={adminStyles.row}>
                <StatusBadge status={publication.status} />
                {publication.collectionName && <Badge tone="accent">{publication.collectionName}</Badge>}
                {!publication.listed && <Badge>Unlisted</Badge>}
              </div>
              <h1 className={styles.title}>{publication.title}</h1>
              {(publication.issue || publication.subtitle) && <p className={styles.subtitle}>{[publication.issue, publication.subtitle].filter(Boolean).join(' — ')}</p>}
            </div>
            <div className={styles.headerActions}>
              {permissions['publication.edit'] && <Button icon={<FilePen />} onClick={() => setEditOpen(true)}>Edit</Button>}
              {permissions['publication.publish'] && !isPublished && publication.status !== 'ARCHIVED' && publication.current && (
                <Button variant="primary" icon={<Send />} loading={actions.busy === 'publish'} onClick={() => actions.changeStatus('publish')}>Publish</Button>
              )}
              <Menu
                label="More actions"
                items={actions.items.filter((item) => item.type === 'separator' || !['Preview', 'Edit details', 'Publish', 'Replace PDF'].includes(item.label))}
                trigger={(props) => (
                  <IconButton label="More actions" variant="secondary" {...props}>
                    <MoreHorizontal />
                  </IconButton>
                )}
              />
            </div>
          </header>

          <Card padded className={styles.linkCard}>
            <div className={styles.linkRow}>
              <div className={styles.linkText}>
                <span className={styles.label}>Public URL</span>
                <code className={styles.url}>{publicUrl}</code>
                <span className={styles.hint}>
                  {isPublished ? 'Live. This link stays the same when the PDF is replaced.' : 'Not public yet — the link works once the publication is published.'}
                </span>
              </div>
              <div className={adminStyles.row}>
                <Button size="sm" icon={<Copy />} onClick={actions.copyLink}>Copy</Button>
                {isPublished && <Button size="sm" icon={<QrCode />} onClick={actions.openQr}>QR code</Button>}
                {isPublished && <ButtonLink size="sm" href={publicUrl} external icon={<ExternalLink aria-hidden="true" />}>Open</ButtonLink>}
              </div>
            </div>
          </Card>

          <Card aria-labelledby="details-title">
            <CardHeader title="Details" titleId="details-title" actions={permissions['publication.edit'] && <Button size="sm" variant="ghost" onClick={() => setEditOpen(true)}>Edit</Button>} />
            <dl className={styles.detailGrid}>
              <div><dt>Issue</dt><dd>{publication.issue ?? '—'}</dd></div>
              <div><dt>Publication date</dt><dd>{formatDate(publication.publicationDate)}</dd></div>
              <div><dt>Collection</dt><dd>{publication.collectionName ?? '—'}</dd></div>
              <div><dt>Language</dt><dd>{languageLabel(publication.language)}</dd></div>
              <div><dt>Public download</dt><dd>{publication.allowDownload ? 'Allowed' : 'Off'}</dd></div>
              <div><dt>Directory</dt><dd>{publication.listed ? 'Listed' : 'Unlisted'}</dd></div>
              <div><dt>Uploaded by</dt><dd>{publication.createdBy ?? '—'}</dd></div>
              <div><dt>Created</dt><dd>{formatDateTime(publication.createdAt)}</dd></div>
              <div><dt>Last updated</dt><dd>{formatDateTime(publication.updatedAt)}{publication.updatedBy ? ` · ${publication.updatedBy}` : ''}</dd></div>
              <div><dt>First published</dt><dd>{formatDateTime(publication.publishedAt)}</dd></div>
              {publication.description && <div className={styles.span}><dt>Description</dt><dd>{publication.description}</dd></div>}
            </dl>
          </Card>

          {analytics && (
            <Card aria-labelledby="analytics-title">
              <CardHeader title="Analytics" titleId="analytics-title" />
              <div className={styles.stats}>
                <div><span>Total views</span><strong>{analytics.views.toLocaleString('en')}</strong></div>
                <div><span>Reader sessions</span><strong>{analytics.sessions.toLocaleString('en')}</strong></div>
                <div><span>Page turns</span><strong>{analytics.pageTurns.toLocaleString('en')}</strong></div>
                <div><span>Avg. pages viewed</span><strong>{analytics.avgPagesViewed.toFixed(1)}</strong></div>
                <div><span>Completion rate</span><strong>{percent(analytics.completionRate)}</strong></div>
              </div>
              {analytics.sessions > 0 && (
                <div className={styles.analyticsMore}>
                  {pageViews.length > 0 && (
                    <div>
                      <h3 className={styles.subhead}>Readers per page (current version)</h3>
                      <div className={styles.bars} role="img" aria-label={`Readers per page: ${pageViews.map((p) => `page ${p.page}: ${p.sessions}`).join(', ')}`}>
                        {pageViews.map((p) => (
                          <span key={p.page} className={styles.bar} style={{ height: `${Math.max(4, (p.sessions / maxPageViews) * 100)}%` }} title={`Page ${p.page}: ${p.sessions}`} />
                        ))}
                      </div>
                    </div>
                  )}
                  {devices.length > 0 && (
                    <div>
                      <h3 className={styles.subhead}>Devices</h3>
                      <ul className={styles.deviceList}>
                        {devices.map((d) => (
                          <li key={d.device}><span>{d.device}</span><strong>{d.views}</strong></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}

          <Card aria-labelledby="versions-title">
            <CardHeader
              title="Version history"
              titleId="versions-title"
              actions={permissions['publication.replacePdf'] && publication.status !== 'ARCHIVED' && <Button size="sm" icon={<RefreshCw />} onClick={() => setReplaceOpen(true)}>Replace PDF</Button>}
            />
            {publication.versions.length === 0 ? (
              <p className={styles.empty}>No PDF has been uploaded yet.</p>
            ) : (
              <TableWrap label="Versions">
                <thead>
                  <tr>
                    <th scope="col">Version</th>
                    <th scope="col">File</th>
                    <th scope="col">Pages</th>
                    <th scope="col">Uploaded</th>
                    <th scope="col"><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {publication.versions.map((version) => (
                    <tr key={version.id}>
                      <td>
                        <strong>v{version.versionNumber}</strong> {version.isCurrent && <Badge tone="success">Current</Badge>}
                      </td>
                      <td>
                        <div className={styles.fileName}>{version.fileName}</div>
                        <div className={styles.hint}>{formatBytes(version.fileSize)} · {describePageSize(version.pageWidth, version.pageHeight)}</div>
                      </td>
                      <td>{version.pageCount}</td>
                      <td>
                        {formatDateTime(version.createdAt)}
                        <div className={styles.hint}>{version.uploadedBy ?? '—'}</div>
                      </td>
                      <td>
                        <div className={styles.versionActions}>
                          <ButtonLink size="sm" variant="ghost" href={`/admin/publications/${publication.id}/preview?version=${version.versionNumber}`} icon={<Eye aria-hidden="true" />}>View</ButtonLink>
                          {permissions['publication.downloadOriginal'] && (
                            <a className={styles.iconLink} href={`/api/publications/${publication.id}/file?kind=download&version=${version.versionNumber}`} aria-label={`Download version ${version.versionNumber}`} title="Download original">
                              <Download aria-hidden="true" />
                            </a>
                          )}
                          {permissions['version.restore'] && !version.isCurrent && <VersionRestoreButton publicationId={publication.id} version={version} />}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <Card aria-labelledby="history-title">
            <CardHeader title="Activity history" titleId="history-title" />
            <ActivityFeed items={activity} linkPublications={false} />
          </Card>
        </div>
      </div>

      {actions.dialogs}
      {permissions['publication.edit'] && <EditDialog open={editOpen} onClose={() => setEditOpen(false)} publication={publication} collections={collections} publicBaseUrl={publicBaseUrl} />}
      {permissions['publication.replacePdf'] && <ReplaceDialog open={replaceOpen} onClose={() => setReplaceOpen(false)} publication={publication} maxBytes={maxBytes} />}
    </>
  );
}
