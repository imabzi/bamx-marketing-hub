import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { ToastProvider } from '@/components/ui/Toast';
import { getWorkspace, requireMember } from '@/lib/session';

export const metadata: Metadata = { title: { default: 'Dashboard', template: '%s · BAMX Publications' }, robots: { index: false } };
export const dynamic = 'force-dynamic';

/** Authentication gate for everything under /admin (pages re-check permissions themselves). */
export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  const workspace = await getWorkspace();
  return (
    <ToastProvider>
      <div style={{ '--accent': workspace.accentColor } as CSSProperties}>{children}</div>
    </ToastProvider>
  );
}
