'use client';

import { Check, Download, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ClientFlipbook } from '@/components/flipbook/ClientFlipbook';
import { trackEvent } from '@/components/public/gtag';
import { fullTitle } from '@/lib/domain';

interface PublicViewerProps {
  slug: string;
  title: string;
  issue: string | null;
  collectionName: string | null;
  allowDownload: boolean;
  /** Stable public URL of the publication record (/publications/[slug]), never a file URL. */
  shareUrl: string;
  versionNumber: number;
  pageWidth: number;
  pageHeight: number;
  background: string;
  accent: string;
}

function ShareButton({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this link', url);
    }
  };
  return (
    <button type="button" className="viewer-action" onClick={share} aria-label={copied ? 'Link copied' : 'Share publication'}>
      {copied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
      <span aria-live="polite">{copied ? 'Copied' : 'Share'}</span>
    </button>
  );
}

export function PublicViewer(props: PublicViewerProps) {
  useEffect(() => {
    trackEvent('publication_view', { publication_slug: props.slug, publication_title: props.title });
  }, [props.slug, props.title]);

  return (
    <ClientFlipbook
      // The version in the URL makes a replaced PDF load fresh while the page URL stays the same.
      documentUrl={`/api/public/p/${props.slug}/pdf?v=${props.versionNumber}`}
      pageWidth={props.pageWidth}
      pageHeight={props.pageHeight}
      title={props.title}
      kicker={[props.collectionName, props.issue].filter(Boolean).join(' · ') || 'BAMX Publications'}
      backHref="/publications"
      backLabel="All publications"
      analyticsSlug={props.slug}
      background={props.background}
      accent={props.accent}
      headerActions={
        <>
          {props.allowDownload && (
            <a className="viewer-action" href={`/api/public/p/${props.slug}/file?kind=download`} download aria-label="Download PDF">
              <Download aria-hidden="true" />
              <span>Download</span>
            </a>
          )}
          <ShareButton url={props.shareUrl} title={fullTitle(props.title, props.issue)} />
        </>
      }
    />
  );
}
