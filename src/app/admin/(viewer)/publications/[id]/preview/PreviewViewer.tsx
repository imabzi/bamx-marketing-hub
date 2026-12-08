'use client';

import { useRouter } from 'next/navigation';
import { ClientFlipbook } from '@/components/flipbook/ClientFlipbook';

interface Props {
  id: string;
  title: string;
  issue: string | null;
  versionNumber: number;
  isCurrent: boolean;
  pageWidth: number;
  pageHeight: number;
  embed: boolean;
  background: string;
  accent: string;
}

export function PreviewViewer({ id, title, issue, versionNumber, isCurrent, pageWidth, pageHeight, embed, background, accent }: Props) {
  const router = useRouter();
  return (
    <ClientFlipbook
      documentUrl={`/api/publications/${id}/pdf?version=${versionNumber}`}
      pageWidth={pageWidth}
      pageHeight={pageHeight}
      title={title}
      kicker={[issue, `Preview · version ${versionNumber}${isCurrent ? '' : ' (not current)'}`].filter(Boolean).join(' · ')}
      headerActions={<span className="viewer-badge">Preview</span>}
      onClose={embed ? undefined : () => router.push(`/admin/publications/${id}`)}
      closeLabel="Close preview"
      background={background}
      accent={accent}
    />
  );
}
