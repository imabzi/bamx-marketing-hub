import type { ReactNode } from 'react';
import { STATUS_LABEL, type PublicationStatus } from '@/lib/domain';
import styles from './ui.module.css';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

export function Badge({ tone = 'neutral', dot = false, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`${styles.badge} ${styles[`tone-${tone}`]}`}>
      {dot && <span className={styles.badgeDot} aria-hidden="true" />}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<PublicationStatus, Tone> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  UNPUBLISHED: 'neutral',
  ARCHIVED: 'info',
};

export function StatusBadge({ status }: { status: PublicationStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]} dot>
      {STATUS_LABEL[status]}
    </Badge>
  );
}
