import type { CSSProperties, ReactNode } from 'react';
import styles from './ui.module.css';

export function Card({ children, padded = false, className, as: Tag = 'section', ...rest }: { children: ReactNode; padded?: boolean; className?: string; as?: 'section' | 'div' | 'article'; 'aria-labelledby'?: string }) {
  return (
    <Tag className={[styles.card, padded ? styles.cardPadded : '', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, titleId, actions }: { title: ReactNode; titleId?: string; actions?: ReactNode }) {
  return (
    <div className={styles.cardHeader}>
      <h2 id={titleId} className={styles.cardTitle}>{title}</h2>
      {actions}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className={styles.empty}>
      {icon && <div className={styles.emptyIcon} aria-hidden="true">{icon}</div>}
      <h2 className={styles.emptyTitle}>{title}</h2>
      {text && <p className={styles.emptyText}>{text}</p>}
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

export function Skeleton({ width = '100%', height = 14, style }: { width?: number | string; height?: number | string; style?: CSSProperties }) {
  return <span className={styles.skeleton} style={{ display: 'block', width, height, ...style }} aria-hidden="true" />;
}

export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className={styles.tableWrap} role="region" aria-label={label} tabIndex={0}>
      <table className={styles.table}>{children}</table>
    </div>
  );
}
