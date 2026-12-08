'use client';

import { FolderOpen, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import adminStyles from '@/app/admin/admin.module.css';
import { Button, IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, PrefixedInput, Textarea } from '@/components/ui/Field';
import { Menu } from '@/components/ui/Menu';
import { EmptyState } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import { apiRequest, type ClientApiError } from '@/lib/clientApi';
import { formatDate, slugify } from '@/lib/domain';
import styles from './collections.module.css';

interface CollectionItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  count: number;
  updatedAt: string;
  covers: { id: string; title: string; url: string }[];
}

type Editing = { mode: 'create' } | { mode: 'edit'; collection: CollectionItem } | null;

function CollectionDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  // Reset the form whenever a different collection is opened (during render,
  // so the dialog never shows the previous values for a frame).
  const [openedFor, setOpenedFor] = useState<Editing>(null);
  if (editing !== openedFor) {
    setOpenedFor(editing);
    if (editing) {
      const current = editing.mode === 'edit' ? editing.collection : null;
      setName(current?.name ?? '');
      setSlug(current?.slug ?? '');
      setDescription(current?.description ?? '');
      setError(null);
      setSlugTouched(Boolean(current));
    }
  }

  const save = async () => {
    if (!name.trim()) return setError({ field: 'name', message: 'Name is required.' });
    setSaving(true);
    setError(null);
    try {
      const body = { name, slug: slug || slugify(name), description: description || null };
      if (editing?.mode === 'edit') await apiRequest(`/api/collections/${editing.collection.id}`, { method: 'PATCH', json: body });
      else await apiRequest('/api/collections', { json: body });
      toast.success(editing?.mode === 'edit' ? 'Collection updated' : 'Collection created');
      onClose();
      router.refresh();
    } catch (caught) {
      const apiError = caught as ClientApiError;
      setError({ field: apiError.code === 'slug_taken' ? 'slug' : apiError.field, message: apiError.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={editing !== null}
      onClose={onClose}
      busy={saving}
      title={editing?.mode === 'edit' ? 'Edit collection' : 'New collection'}
      onSubmit={save}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>{editing?.mode === 'edit' ? 'Save' : 'Create collection'}</Button>
        </>
      }
    >
      <Field label="Name" error={error?.field === 'name' ? error.message : null} hint="e.g. BAMX Horizon">
        {(props) => (
          <Input
            {...props}
            value={name}
            maxLength={120}
            autoFocus
            onChange={(event) => {
              setName(event.target.value);
              if (!slugTouched) setSlug(slugify(event.target.value));
            }}
          />
        )}
      </Field>
      <Field label="Slug" error={error?.field === 'slug' ? error.message : null} hint="Identifier used in URLs and filters.">
        {(props) => (
          <PrefixedInput
            {...props}
            prefix="collection/"
            value={slug}
            maxLength={80}
            spellCheck={false}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value.toLowerCase().replace(/\s+/g, '-'));
            }}
          />
        )}
      </Field>
      <Field label="Description" optional>
        {(props) => <Textarea {...props} value={description} maxLength={1000} rows={3} onChange={(event) => setDescription(event.target.value)} />}
      </Field>
      {error && !['name', 'slug'].includes(error.field ?? '') && <p className={styles.error} role="alert">{error.message}</p>}
    </Dialog>
  );
}

function DeleteCollectionDialog({ collection, onClose }: { collection: CollectionItem | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!collection) return;
    setBusy(true);
    try {
      await apiRequest(`/api/collections/${collection.id}`, { method: 'DELETE' });
      toast.success('Collection deleted');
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
      open={collection !== null}
      onClose={onClose}
      busy={busy}
      title="Delete collection?"
      description={collection && (
        <>
          <strong>{collection.name}</strong> will be removed.{' '}
          {collection.count > 0 ? `Its ${collection.count} publication${collection.count === 1 ? '' : 's'} will be kept, just without a collection.` : 'It has no publications.'}
        </>
      )}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={remove}>Delete collection</Button>
        </>
      }
    />
  );
}

export function CollectionsManager({ collections, canManage }: { collections: CollectionItem[]; canManage: boolean }) {
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<CollectionItem | null>(null);

  return (
    <>
      {canManage && (
        <div className={styles.toolbar}>
          <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ mode: 'create' })}>New collection</Button>
        </div>
      )}

      {collections.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="No collections yet"
          text="Group publications into series such as BAMX Horizon or Annual Reports so the library stays organised."
          action={canManage && <Button variant="primary" icon={<Plus />} onClick={() => setEditing({ mode: 'create' })}>New collection</Button>}
        />
      ) : (
        <ul className={styles.grid}>
          {collections.map((collection) => (
            <li key={collection.id} className={styles.card}>
              <Link href={`/admin/publications?collection=${collection.id}`} className={styles.covers} aria-label={`Show publications in ${collection.name}`}>
                {collection.covers.length === 0 ? (
                  <span className={styles.coverEmpty}><FolderOpen aria-hidden="true" /></span>
                ) : (
                  collection.covers.map((cover, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={cover.id} src={cover.url} alt="" className={styles.coverImage} style={{ zIndex: 3 - index, transform: `translateX(${index * 26}px) rotate(${index * 3}deg)` }} />
                  ))
                )}
              </Link>
              <div className={styles.body}>
                <div className={styles.titleRow}>
                  <h2 className={styles.name}>
                    <Link href={`/admin/publications?collection=${collection.id}`}>{collection.name}</Link>
                  </h2>
                  {canManage && (
                    <Menu
                      label={`Actions for ${collection.name}`}
                      trigger={(props) => (
                        <IconButton label={`Actions for ${collection.name}`} size="sm" {...props}>
                          <MoreHorizontal />
                        </IconButton>
                      )}
                      items={[
                        { label: 'Edit', icon: <Pencil />, onSelect: () => setEditing({ mode: 'edit', collection }) },
                        { label: 'Delete…', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(collection) },
                      ]}
                    />
                  )}
                </div>
                {collection.description && <p className={styles.description}>{collection.description}</p>}
                <p className={adminStyles.muted}>
                  {collection.count} {collection.count === 1 ? 'publication' : 'publications'} · updated {formatDate(collection.updatedAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <CollectionDialog editing={editing} onClose={() => setEditing(null)} />
      <DeleteCollectionDialog collection={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
