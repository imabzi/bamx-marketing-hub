'use client';

import { Archive, ArchiveRestore, Copy, ExternalLink, Eye, EyeOff, FilePen, QrCode, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useShell } from '@/app/admin/AdminShell';
import type { MenuEntry } from '@/components/ui/Menu';
import { useToast } from '@/components/ui/Toast';
import { apiRequest } from '@/lib/clientApi';
import { publicPath, type PublicationStatus } from '@/lib/domain';
import { DeletePublicationDialog } from './DeletePublicationDialog';
import { QrDialog } from './QrDialog';

export interface ActionTarget {
  id: string;
  title: string;
  slug: string;
  status: PublicationStatus;
  hasPdf: boolean;
}

type StatusAction = 'publish' | 'unpublish' | 'archive' | 'restore';
const DONE: Record<StatusAction, string> = {
  publish: 'Publication published',
  unpublish: 'Publication unpublished',
  archive: 'Publication archived',
  restore: 'Publication restored',
};

/** All publication actions in one place, filtered by the member's permissions. */
export function usePublicationActions(publication: ActionTarget, options: { onDeleted?: () => void } = {}) {
  const { permissions, publicBaseUrl } = useShell();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<StatusAction | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const publicUrl = `${publicBaseUrl}${publicPath(publication.slug)}`;
  const isPublished = publication.status === 'PUBLISHED';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success(isPublished ? 'Link copied' : 'Link copied — it works once the publication is published');
    } catch {
      window.prompt('Copy this link', publicUrl);
    }
  };

  const changeStatus = async (action: StatusAction) => {
    setBusy(action);
    try {
      await apiRequest(`/api/publications/${publication.id}/status`, { json: { action } });
      toast.success(DONE[action]);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const items: MenuEntry[] = [];
  if (publication.hasPdf) items.push({ label: 'Preview', icon: <Eye />, href: `/admin/publications/${publication.id}/preview` });
  if (isPublished) items.push({ label: 'Open public link', icon: <ExternalLink />, href: publicUrl, external: true });
  items.push({ label: 'Copy public link', icon: <Copy />, onSelect: copyLink });
  if (isPublished) items.push({ label: 'QR code', icon: <QrCode />, onSelect: () => setQrOpen(true) });

  const editing: MenuEntry[] = [];
  if (permissions['publication.edit']) editing.push({ label: 'Edit details', icon: <FilePen />, href: `/admin/publications/${publication.id}?edit=1` });
  if (permissions['publication.replacePdf'] && publication.status !== 'ARCHIVED') editing.push({ label: 'Replace PDF', icon: <RefreshCw />, href: `/admin/publications/${publication.id}?replace=1` });
  if (permissions['publication.publish'] && ['DRAFT', 'UNPUBLISHED'].includes(publication.status) && publication.hasPdf) editing.push({ label: 'Publish', icon: <Send />, onSelect: () => changeStatus('publish') });
  if (permissions['publication.publish'] && isPublished) editing.push({ label: 'Unpublish', icon: <EyeOff />, onSelect: () => changeStatus('unpublish') });
  if (permissions['publication.archive'] && publication.status !== 'ARCHIVED') editing.push({ label: 'Archive', icon: <Archive />, onSelect: () => changeStatus('archive') });
  if (permissions['publication.restore'] && publication.status === 'ARCHIVED') editing.push({ label: 'Restore from archive', icon: <ArchiveRestore />, onSelect: () => changeStatus('restore') });
  if (editing.length) items.push({ type: 'separator' }, ...editing);
  if (permissions['publication.delete']) items.push({ type: 'separator' }, { label: 'Delete permanently…', icon: <Trash2 />, danger: true, onSelect: () => setDeleteOpen(true) });

  const dialogs = (
    <>
      <DeletePublicationDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        publication={publication}
        onDeleted={() => {
          setDeleteOpen(false);
          toast.success('Publication deleted');
          if (options.onDeleted) options.onDeleted();
          else router.refresh();
        }}
      />
      <QrDialog open={qrOpen} onClose={() => setQrOpen(false)} url={publicUrl} name={publication.slug} />
    </>
  );

  return { items, dialogs, busy, changeStatus, copyLink, publicUrl, openQr: () => setQrOpen(true), openDelete: () => setDeleteOpen(true) };
}
