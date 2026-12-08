'use client';

import { Archive, ArchiveRestore, ExternalLink, Eye, EyeOff, ImageIcon, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ImageField } from '@/components/content/ImageField';
import styles from '@/components/content/content.module.css';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Menu, type MenuEntry } from '@/components/ui/Menu';
import { EmptyState } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import { apiRequest, uploadImage, type ClientApiError } from '@/lib/clientApi';
import {
  CONTENT_STATUS_LABEL,
  CONTENT_STATUSES,
  formatDate,
  hostMatches,
  SOCIAL_PLATFORM_HOSTS,
  SOCIAL_PLATFORM_LABEL,
  SOCIAL_PLATFORMS,
  type ContentStatus,
  type SocialPlatform,
} from '@/lib/domain';

export interface SocialPostItem {
  id: string;
  platform: SocialPlatform;
  title: string | null;
  caption: string | null;
  externalUrl: string;
  publicationDate: string | null;
  status: ContentStatus;
  imageUrl: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

interface Permissions {
  manage: boolean;
  publish: boolean;
  remove: boolean;
}

type Editing = { mode: 'create' } | { mode: 'edit'; post: SocialPostItem } | null;

const label = (post: Pick<SocialPostItem, 'title' | 'caption' | 'platform'>) => post.title || post.caption?.slice(0, 60) || `${SOCIAL_PLATFORM_LABEL[post.platform]} post`;
const emptyForm = { platform: 'INSTAGRAM' as SocialPlatform, title: '', caption: '', externalUrl: '', publicationDate: '', status: 'DRAFT' as ContentStatus };

function PostDialog({ editing, canPublish, onClose }: { editing: Editing; canPublish: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const current = editing?.mode === 'edit' ? editing.post : null;

  // Reset the form whenever a different post is opened (during render,
  // so the dialog never shows the previous values for a frame).
  const [openedFor, setOpenedFor] = useState<Editing>(null);
  if (editing !== openedFor) {
    setOpenedFor(editing);
    if (editing) {
      const p = editing.mode === 'edit' ? editing.post : null;
      setForm(p ? { platform: p.platform, title: p.title ?? '', caption: p.caption ?? '', externalUrl: p.externalUrl, publicationDate: p.publicationDate ?? '', status: p.status } : emptyForm);
      setFile(null);
      setError(null);
    }
  }

  const set = <K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const hosts = SOCIAL_PLATFORM_HOSTS[form.platform];
  const urlInvalid = Boolean(form.externalUrl.trim()) && !hostMatches(form.externalUrl.trim(), hosts);

  const save = async () => {
    if (!form.externalUrl.trim()) return setError({ field: 'externalUrl', message: 'The link to the original post is required.' });
    if (urlInvalid) return setError({ field: 'externalUrl', message: `Use an https:// link on ${hosts.join(' or ')}.` });
    if (form.status === 'PUBLISHED' && !file && !current?.imageUrl) return setError({ field: 'image', message: 'Add the post image before publishing.' });
    setSaving(true);
    setError(null);
    const body = {
      platform: form.platform,
      title: form.title || null,
      caption: form.caption || null,
      externalUrl: form.externalUrl.trim(),
      publicationDate: form.publicationDate || null,
      status: form.status,
    };
    try {
      if (current) {
        // Image first: a post can only be published once it has one.
        if (file) await uploadImage(`/api/social-posts/${current.id}/image`, file);
        await apiRequest(`/api/social-posts/${current.id}`, { method: 'PATCH', json: body });
      } else {
        const { post } = await apiRequest<{ post: { id: string } }>('/api/social-posts', { json: { ...body, status: 'DRAFT' } });
        if (file) await uploadImage(`/api/social-posts/${post.id}/image`, file);
        if (form.status !== 'DRAFT') await apiRequest(`/api/social-posts/${post.id}`, { method: 'PATCH', json: { status: form.status } });
      }
      toast.success(current ? 'Post saved' : 'Post created');
      onClose();
      router.refresh();
    } catch (caught) {
      const apiError = caught as ClientApiError;
      setError({ field: apiError.field, message: apiError.message });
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
      title={current ? 'Edit social post' : 'New social post'}
      description="Use the post’s own image and the link to the original post. Cards open that post in a new tab."
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>{current ? 'Save' : 'Create post'}</Button>
        </>
      }
    >
      <div className={styles.formGrid}>
        <Field label="Platform">
          {(props) => (
            <Select {...props} value={form.platform} onChange={(e) => set('platform', e.target.value as SocialPlatform)}>
              {SOCIAL_PLATFORMS.map((platform) => <option key={platform} value={platform}>{SOCIAL_PLATFORM_LABEL[platform]}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Publication date" optional error={fieldError('publicationDate')} hint="Used for ordering (newest first).">
          {(props) => <Input {...props} type="date" value={form.publicationDate} onChange={(e) => set('publicationDate', e.target.value)} />}
        </Field>
        <div className={styles.full}>
          <Field
            label="External post URL"
            error={fieldError('externalUrl') ?? (urlInvalid ? `Use an https:// link on ${hosts.join(' or ')}.` : null)}
            hint={`The original post, e.g. https://www.${hosts[0]}/p/…`}
          >
            {(props) => <Input {...props} type="url" inputMode="url" value={form.externalUrl} maxLength={500} spellCheck={false} placeholder={`https://www.${hosts[0]}/…`} onChange={(e) => set('externalUrl', e.target.value)} />}
          </Field>
        </div>
        <div className={styles.full}>
          <ImageField
            label="Image"
            hint="The post visual, ideally square (1:1). JPEG/PNG/WebP up to 4 MB — stored in BAMX storage and optimised automatically (no hotlinking)."
            currentUrl={current?.imageUrl ?? null}
            aspect="1 / 1"
            file={file}
            onFile={setFile}
            removed={false}
            onRemove={() => undefined}
            allowRemove={false}
            error={fieldError('image')}
            disabled={saving}
          />
        </div>
        <Field label="Title" optional error={fieldError('title')} hint="Short label or category.">
          {(props) => <Input {...props} value={form.title} maxLength={160} onChange={(e) => set('title', e.target.value)} />}
        </Field>
        <Field label="Status" hint={canPublish ? 'Only published posts are public.' : 'Your role cannot publish.'}>
          {(props) => (
            <Select {...props} value={form.status} disabled={!canPublish} onChange={(e) => set('status', e.target.value as ContentStatus)}>
              {CONTENT_STATUSES.map((status) => <option key={status} value={status}>{CONTENT_STATUS_LABEL[status]}</option>)}
            </Select>
          )}
        </Field>
        <div className={styles.full}>
          <Field label="Caption" optional error={fieldError('caption')} hint="Shown under the image (two lines).">
            {(props) => <Textarea {...props} value={form.caption} maxLength={500} rows={3} onChange={(e) => set('caption', e.target.value)} />}
          </Field>
        </div>
      </div>
      {error && !['externalUrl', 'image', 'title', 'caption', 'publicationDate'].includes(error.field ?? '') && <p className={styles.error} role="alert">{error.message}</p>}
    </Dialog>
  );
}

function DeleteDialog({ post, onClose }: { post: SocialPostItem | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!post) return;
    setBusy(true);
    try {
      await apiRequest(`/api/social-posts/${post.id}`, { method: 'DELETE' });
      toast.success('Post deleted');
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
      open={post !== null}
      onClose={onClose}
      busy={busy}
      title="Delete social post?"
      description={post && <><strong>{label(post)}</strong> and its stored image will be removed permanently. The original post on {SOCIAL_PLATFORM_LABEL[post.platform]} is not affected.</>}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={remove}>Delete post</Button>
        </>
      }
    />
  );
}

type Filter = 'ALL' | ContentStatus;

export function SocialPostsManager({ posts, permissions }: { posts: SocialPostItem[]; permissions: Permissions }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<SocialPostItem | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const visible = useMemo(() => (filter === 'ALL' ? posts.filter((p) => p.status !== 'ARCHIVED') : posts.filter((p) => p.status === filter)), [posts, filter]);
  const publishedCount = posts.filter((p) => p.status === 'PUBLISHED').length;

  const setStatus = async (post: SocialPostItem, status: ContentStatus) => {
    try {
      await apiRequest(`/api/social-posts/${post.id}`, { method: 'PATCH', json: { status } });
      toast.success(`${label(post)}: ${CONTENT_STATUS_LABEL[status].toLowerCase()}`);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const actions = (post: SocialPostItem): MenuEntry[] => {
    const items: MenuEntry[] = [];
    if (permissions.manage) items.push({ label: 'Edit', icon: <Pencil />, onSelect: () => setEditing({ mode: 'edit', post }) });
    items.push({ label: 'Open original post', icon: <ExternalLink />, href: post.externalUrl, external: true });
    if (permissions.publish) {
      if (post.status !== 'PUBLISHED') items.push({ label: 'Publish', icon: <Eye />, onSelect: () => void setStatus(post, 'PUBLISHED') });
      if (post.status === 'PUBLISHED') items.push({ label: 'Unpublish (back to draft)', icon: <EyeOff />, onSelect: () => void setStatus(post, 'DRAFT') });
      if (post.status !== 'ARCHIVED') items.push({ label: 'Archive', icon: <Archive />, onSelect: () => void setStatus(post, 'ARCHIVED') });
      if (post.status === 'ARCHIVED') items.push({ label: 'Restore to draft', icon: <ArchiveRestore />, onSelect: () => void setStatus(post, 'DRAFT') });
    }
    if (permissions.remove) items.push({ type: 'separator' }, { label: 'Delete…', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(post) });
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
        {permissions.manage && <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ mode: 'create' })}>New post</Button>}
      </div>

      {publishedCount === 0 && (
        <p className={styles.note}>
          No post is published yet, so the homepage and /social-media show four template cards (BAMX project imagery linking to the official Instagram profile). They disappear automatically as soon as the first post is published.
        </p>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<ImageIcon />}
          title={posts.length === 0 ? 'No social posts yet' : 'Nothing here'}
          text={posts.length === 0 ? 'Add a post with its image and the link to the original post, then publish it.' : 'No posts with this status.'}
          action={permissions.manage && posts.length === 0 && <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ mode: 'create' })}>New post</Button>}
        />
      ) : (
        <ul className={styles.grid}>
          {visible.map((post) => {
            const menu = actions(post);
            return (
              <li key={post.id} className={styles.card}>
                <div className={styles.thumb} style={{ aspectRatio: '1 / 1' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {post.imageUrl ? <img src={post.imageUrl} alt="" loading="lazy" /> : <ImageIcon aria-hidden="true" />}
                  <span className={styles.thumbBadge}><StatusBadge status={post.status} /></span>
                </div>
                <div className={styles.body}>
                  <div className={styles.titleRow}>
                    <h2 className={styles.title}>{label(post)}</h2>
                    <Menu
                      label={`Actions for ${label(post)}`}
                      trigger={(props) => (
                        <IconButton label={`Actions for ${label(post)}`} size="sm" {...props}>
                          <MoreHorizontal />
                        </IconButton>
                      )}
                      items={menu}
                    />
                  </div>
                  <p className={styles.meta}>
                    {SOCIAL_PLATFORM_LABEL[post.platform]} · {post.publicationDate ? formatDate(post.publicationDate) : 'No date'} · updated {formatDate(post.updatedAt)}
                    {post.updatedBy ? ` by ${post.updatedBy}` : ''}
                  </p>
                  {!post.imageUrl && <p className={styles.error}>No image — cannot be published yet.</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <PostDialog editing={editing} canPublish={permissions.publish} onClose={() => setEditing(null)} />
      <DeleteDialog post={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
