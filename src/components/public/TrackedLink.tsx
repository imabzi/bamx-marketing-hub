'use client';

import Link from 'next/link';
import type { AnchorHTMLAttributes } from 'react';
import { trackEvent } from './gtag';

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  event: string;
  params: Record<string, string>;
  external?: boolean;
};

/** A link that also reports a GA4 event (project_click, material_click, …). */
export function TrackedLink({ href, event, params, external, onClick, ...rest }: Props) {
  const handle: Props['onClick'] = (e) => {
    trackEvent(event, params);
    onClick?.(e);
  };
  return external ? (
    <a href={href} target="_blank" rel="noopener" onClick={handle} {...rest} />
  ) : (
    <Link href={href} onClick={handle} {...rest} />
  );
}
