'use client';

import { AlertTriangle } from 'lucide-react';
import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Surface';

/** Friendly fallback for unexpected admin errors (details go to the server log, not the user). */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <EmptyState
      icon={<AlertTriangle />}
      title="Something went wrong"
      text={
        <>
          This page could not be loaded. Please try again — if it keeps happening, contact IT{error.digest ? ` and mention reference ${error.digest}` : ''}.
        </>
      }
      action={
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="primary" onClick={reset}>Try again</Button>
          <ButtonLink href="/admin">Dashboard</ButtonLink>
        </div>
      }
    />
  );
}
