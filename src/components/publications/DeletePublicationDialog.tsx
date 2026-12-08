'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input } from '@/components/ui/Field';
import { apiRequest } from '@/lib/clientApi';

interface Props {
  open: boolean;
  onClose: () => void;
  onDeleted: () => void;
  publication: { id: string; title: string };
}

/** Permanent delete needs the title shown and "DELETE" typed (ADMIN only, enforced on the server too). */
export function DeletePublicationDialog({ open, onClose, onDeleted, publication }: Props) {
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each time the dialog opens it starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setConfirm('');
      setError(null);
    }
  }

  const submit = async () => {
    if (confirm !== 'DELETE') return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/publications/${publication.id}`, { method: 'DELETE', json: { confirm } });
      onDeleted();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      title="Delete permanently?"
      description={
        <>
          <strong>{publication.title}</strong> and all of its PDF versions, analytics and its public link will be removed. This cannot be undone.
          Consider <em>archiving</em> instead.
        </>
      }
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy} disabled={confirm !== 'DELETE'}>
            Delete permanently
          </Button>
        </>
      }
    >
      <Field label='Type "DELETE" to confirm' error={error}>
        {(props) => <Input {...props} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" spellCheck={false} />}
      </Field>
    </Dialog>
  );
}
