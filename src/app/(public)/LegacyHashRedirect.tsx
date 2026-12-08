'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * The previous marketing site used hash routes (…/#/project/x11). Hashes never
 * reach the server, so links already shared with partners are redirected here.
 */
export function LegacyHashRedirect() {
  const router = useRouter();
  useEffect(() => {
    const match = /^#\/project\/([\w-]+)/.exec(window.location.hash);
    if (match) router.replace(`/projects/${match[1]}`);
  }, [router]);
  return null;
}
