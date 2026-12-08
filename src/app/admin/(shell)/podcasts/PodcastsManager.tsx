'use client';

import { Archive, ArchiveRestore, Eye, EyeOff, MoreHorizontal, Pencil, Plus, Trash2, Video } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ImageField } from '@/components/content/ImageField';
import styles from '@/components/content/content.module.css';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, PrefixedInput, Select, Textarea } from '@/components/ui/Field';
import { Menu, type MenuEntry } from '@/components/ui/Menu';
import { EmptyState } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import { apiRequest, uploadImage, type ClientApiError } from '@/lib/clientApi';
import { CONTENT_STATUS_LABEL, CONTENT_STATUSES, formatDate, slugify, type ContentStatus } from '@/lib/domain';
import { youtubeThumbnail, youtubeVideoId } from '@/lib/youtube';

export interface PodcastItem {
  id: string;
  title: string;
  slug: string;
  subtitle: string | null;
  guest: string | null;
  description: string | null;
  youtubeUrl: string | null;
  publicationDate: string | null;
  status: ContentStatus;
  thumbnailUrl: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

interface Permissions {
  manage: boolean;
  publish: boolean;
  remove: boolean;
}

type Editing = { mode: 'create' } | { mode: 'edit'; podcast: PodcastItem } | null;

const emptyForm = { title: '', slug: '', subtitle: '', guest: '', description: '', youtubeUrl: '', publicationDate: '', status: 'DRAFT' as ContentStatus };

function PodcastDialog({ editing, canPublish, onClose }: { editing: Editing; canPublish: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const current = editing?.mode === 'edit' ? editing.podcast : null;

  // Reset the form whenever a different podcast is opened (during render,
  // so the dialog never shows the previous values for a frame).
  const [openedFor, setOpenedFor] = useState<Editing>(null);
  if (editing !== openedFor) {
    setOpenedFor(editing);
    if (editing) {
      const p = editing.mode === 'edit' ? editing.podcast : null;
      setForm(
        p
          ? { title: p.title, slug: p.slug, subtitle: p.subtitle ?? '', guest: p.guest ?? '', description: p.description ?? '', youtubeUrl: p.youtubeUrl ?? '', publicationDate: p.publicationDate ?? '', status: p.status }
          : emptyForm,
      );
      setFile(null);
      setRemoveImage(false);
      setError(null);
      setSlugTouched(Boolean(p));
    }
  }

  const set = (key: keyof typeof emptyForm, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'title' && !slugTouched) next.slug = slugify(value);
      return next;
    });
  };

  const videoId = youtubeVideoId(form.youtubeUrl);
  const urlState = !form.youtubeUrl.trim() ? null : videoId ? 'ok' : 'invalid';

  const save = async () => {
    if (!form.title.trim()) return setError({ field: 'title', message: 'Title is required.' });
    if (urlState === 'invalid') return setError({ field: 'youtubeUrl', message: 'This is not a YouTube video link.' });
    setSaving(true);
    setError(null);
    const body = {
      title: form.title,
      slug: form.slug || slugify(form.title),
      subtitle: form.subtitle || null,
      guest: form.guest || null,
      description: form.description || null,
      youtubeUrl: form.youtubeUrl.trim() || null,
      publicationDate: form.publicationDate || null,
      status: form.status,
    };
    try {
      let id = current?.id;
      if (current) await apiRequest(`/api/podcasts/${current.id}`, { method: 'PATCH', json: body });
      else id = (await apiRequest<{ podcast: { id: string } }>('/api/podcasts', { json: body })).podcast.id;
      if (file && id) await uploadImage(`/api/podcasts/${id}/thumbnail`, file);
      else if (removeImage && id) await apiRequest(`/api/podcasts/${id}/thumbnail`, { method: 'DELETE' });
      toast.success(current ? 'Podcast saved' : 'Podcast created');
      onClose();
      router.refresh();
    } catch (caught) {
      const apiError = caught as ClientApiError;
      setError({ field: apiError.code === 'slug_taken' ? 'slug' : apiError.field, message: apiError.message });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (name: string) => (error?.field === name ? error.message : null);

  return (
    <Dialog
      open={editing !== null}
      onClose={onClose}
      busy={saving}
      wide
      title={current ? 'Edit podcast' : 'New podcast'}
      description="Episodes appear on the homepage and on /podcasts once they are published."
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>{current ? 'Save' : 'Create podcast'}</Button>
        </>
      }
    >
      <div className={styles.formGrid}>
        <div className={styles.full}>
          <Field label="Title" error={fieldError('title')} hint="Episode title, e.g. “Xtalks — Episode 01: …”">
            {(props) => <Input {...props} value={form.title} maxLength={160} autoFocus onChange={(e) => set('title', e.target.value)} />}
          </Field>
        </div>
        <Field label="Guest" optional error={fieldError('guest')}>
          {(props) => <Input {...props} value={form.guest} maxLength={160} onChange={(e) => set('guest', e.target.value)} />}
        </Field>
        <Field label="Subtitle" optional error={fieldError('subtitle')}>
          {(props) => <Input {...props} value={form.subtitle} maxLength={200} onChange={(e) => set('subtitle', e.target.value)} />}
        </Field>
        <div className={styles.full}>
          <Field
            label="YouTube URL"
            optional
            error={fieldError('youtubeUrl') ?? (urlState === 'invalid' ? 'This is not a YouTube video link.' : null)}
            hint={urlState === 'ok' ? <span className={styles.detected}>✓ YouTube video detected — the card will open it in a video player.</span> : 'Paste the episode’s YouTube link. Without one, the card shows “Coming soon”.'}
          >
            {(props) => <Input {...props} type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" value={form.youtubeUrl} maxLength={500} spellCheck={false} onChange={(e) => set('youtubeUrl', e.target.value)} />}
          </Field>
        </div>
        <div className={styles.full}>
          <ImageField
            label="Thumbnail"
            hint="16:9 image, JPEG/PNG/WebP up to 4 MB (optimised automatically). Without one, the YouTube thumbnail or a branded Xtalks cover is used."
            currentUrl={current?.thumbnailUrl ?? null}
            fallbackUrl={videoId ? youtubeThumbnail(videoId) : null}
            aspect="16 / 9"
            file={file}
            onFile={setFile}
            removed={removeImage}
            onRemove={setRemoveImage}
            disabled={saving}
          />
        </div>
        <div className={styles.full}>
          <Field label="Description" optional error={fieldError('description')}>
            {(props) => <Textarea {...props} value={form.description} maxLength={2000} rows={3} onChange={(e) => set('description', e.target.value)} />}
          </Field>
        </div>
        <Field label="Publication date" optional error={fieldError('publicationDate')} hint="Used for ordering (newest first).">
          {(props) => <Input {...props} type="date" value={form.publicationDate} onChange={(e) => set('publicationDate', e.target.value)} />}
        </Field>
        <Field label="Status" hint={canPublish ? 'Only published episodes are public.' : 'Your role cannot publish.'}>
          {(props) => (
            <Select {...props} value={form.status} disabled={!canPublish} onChange={(e) => set('status', e.target.value)}>
              {CONTENT_STATUSES.map((status) => <option key={status} value={status}>{CONTENT_STATUS_LABEL[status]}</option>)}
            </Select>
          )}
        </Field>
        <div className={styles.full}>
          <Field label="Slug" error={fieldError('slug')} hint="Identifier used in links to this episode on /podcasts.">
            {(props) => (
              <PrefixedInput
                {...props}
                prefix="/podcasts#"
                value={form.slug}
                maxLength={80}
                spellCheck={false}
                onChange={(e) => {
                  setSlugTouched(true);
                  set('slug', e.target.value.toLowerCase().replace(/\s+/g, '-'));
                }}
              />
            )}
          </Field>
        </div>
      </div>
      {error && !['title', 'slug', 'guest', 'subtitle', 'youtubeUrl', 'description', 'publicationDate'].includes(error.field ?? '') && (
        <p className={styles.error} role="alert">{error.message}</p>
      )}
    </Dialog>
  );
}

function DeleteDialog({ podcast, onClose }: { podcast: PodcastItem | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!podcast) return;
    setBusy(true);
    try {
      await apiRequest(`/api/podcasts/${podcast.id}`, { method: 'DELETE' });
      toast.success('Podcast deleted');
      onClose();
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={podcast !== null}
      onClose={onClose}
      busy={busy}
      title="Delete podcast?"
      description={podcast && <><strong>{podcast.title}</strong> and its thumbnail will be removed permanently. To only hide it, unpublish or archive it instead.</>}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={remove}>Delete podcast</Button>
        </>
      }
    />
  );
}

type Filter = 'ALL' | ContentStatus;

export function PodcastsManager({ podcasts, permissions }: { podcasts: PodcastItem[]; permissions: Permissions }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<PodcastItem | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const visible = useMemo(() => (filter === 'ALL' ? podcasts.filter((p) => p.status !== 'ARCHIVED') : podcasts.filter((p) => p.status === filter)), [podcasts, filter]);
  const publishedCount = podcasts.filter((p) => p.status === 'PUBLISHED').length;

  const setStatus = async (podcast: PodcastItem, status: ContentStatus) => {
    try {
      await apiRequest(`/api/podcasts/${podcast.id}`, { method: 'PATCH', json: { status } });
      toast.success(`${podcast.title}: ${CONTENT_STATUS_LABEL[status].toLowerCase()}`);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const actions = (podcast: PodcastItem): MenuEntry[] => {
    const items: MenuEntry[] = [];
    if (permissions.manage) items.push({ label: 'Edit', icon: <Pencil />, onSelect: () => setEditing({ mode: 'edit', podcast }) });
    if (permissions.publish) {
      if (podcast.status !== 'PUBLISHED') items.push({ label: 'Publish', icon: <Eye />, onSelect: () => void setStatus(podcast, 'PUBLISHED') });
      if (podcast.status === 'PUBLISHED') items.push({ label: 'Unpublish (back to draft)', icon: <EyeOff />, onSelect: () => void setStatus(podcast, 'DRAFT') });
      if (podcast.status !== 'ARCHIVED') items.push({ label: 'Archive', icon: <Archive />, onSelect: () => void setStatus(podcast, 'ARCHIVED') });
      if (podcast.status === 'ARCHIVED') items.push({ label: 'Restore to draft', icon: <ArchiveRestore />, onSelect: () => void setStatus(podcast, 'DRAFT') });
    }
    if (permissions.remove) items.push({ type: 'separator' }, { label: 'Delete…', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(podcast) });
    return items;
  };

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Filter by status">
          {(['ALL', ...CONTENT_STATUSES] as Filter[]).map((value) => (
            <button key={value} type="button" className={styles.filter} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value === 'ALL' ? 'Active' : CONTENT_STATUS_LABEL[value]}
            </button>
          ))}
        </div>
        {permissions.manage && <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ mode: 'create' })}>New podcast</Button>}
      </div>

      {publishedCount === 0 && (
        <p className={styles.note}>
          No episode is published yet, so the homepage and /podcasts show four “Coming soon” template cards. They disappear automatically as soon as the first episode is published.
        </p>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<Video />}
          title={podcasts.length === 0 ? 'No podcasts yet' : 'Nothing here'}
          text={podcasts.length === 0 ? 'Add an Xtalks episode with its YouTube link. Publish it to show it on the website.' : 'No podcasts with this status.'}
          action={permissions.manage && podcasts.length === 0 && <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ mode: 'create' })}>New podcast</Button>}
        />
      ) : (
        <ul className={styles.grid}>
          {visible.map((podcast) => {
            const videoId = youtubeVideoId(podcast.youtubeUrl);
            const image = podcast.thumbnailUrl ?? (videoId ? youtubeThumbnail(videoId) : null);
            const menu = actions(podcast);
            return (
              <li key={podcast.id} className={styles.card}>
                <div className={styles.thumb} style={{ aspectRatio: '16 / 9' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {image ? <img src={image} alt="" loading="lazy" /> : <Video aria-hidden="true" />}
                  <span className={styles.thumbBadge}><StatusBadge status={podcast.status} /></span>
                </div>
                <div className={styles.body}>
                  <div className={styles.titleRow}>
                    <h2 className={styles.title}>{podcast.title}</h2>
                    {menu.length > 0 && (
                      <Menu
                        label={`Actions for ${podcast.title}`}
                        trigger={(props) => (
                          <IconButton label={`Actions for ${podcast.title}`} size="sm" {...props}>
                            <MoreHorizontal />
                          </IconButton>
                        )}
                        items={menu}
                      />
                    )}
                  </div>
                  {podcast.guest && <p className={styles.meta}>Guest: {podcast.guest}</p>}
                  <p className={styles.meta}>
                    {podcast.publicationDate ? formatDate(podcast.publicationDate) : 'No date'} · updated {formatDate(podcast.updatedAt)}
                    {podcast.updatedBy ? ` by ${podcast.updatedBy}` : ''}
                  </p>
                  <div className={styles.flags}>
                    {videoId ? <Badge tone="success">YouTube linked</Badge> : <Badge tone="warning">No YouTube link · “Coming soon”</Badge>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <PodcastDialog editing={editing} canPublish={permissions.publish} onClose={() => setEditing(null)} />
      <DeleteDialog podcast={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
