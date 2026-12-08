'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import styles from './ui.module.css';

export type MenuEntry =
  | { type?: 'item'; label: string; icon?: ReactNode; onSelect?: () => void; href?: string; external?: boolean; danger?: boolean }
  | { type: 'separator' };

interface MenuProps {
  /** Renders the trigger; spread the given props onto a button. */
  trigger: (props: { 'aria-haspopup': 'menu'; 'aria-expanded': boolean; 'aria-controls': string; onClick: () => void; onKeyDown: (e: React.KeyboardEvent) => void }) => ReactNode;
  items: MenuEntry[];
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
  label: string;
}

/** Dropdown menu with keyboard support (arrows, Home/End, Escape). */
export function Menu({ trigger, items, align = 'right', direction = 'down', label }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const focusItem = (index: number) => {
    const elements = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    if (!elements?.length) return;
    elements[(index + elements.length) % elements.length].focus();
  };

  useEffect(() => {
    if (!open) return;
    focusItem(0);
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const close = () => {
    setOpen(false);
    (rootRef.current?.querySelector('[aria-haspopup="menu"]') as HTMLElement | null)?.focus();
  };

  const onMenuKeyDown = (event: React.KeyboardEvent) => {
    const elements = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const current = elements.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') { event.preventDefault(); focusItem(current + 1); }
    if (event.key === 'ArrowUp') { event.preventDefault(); focusItem(current - 1); }
    if (event.key === 'Home') { event.preventDefault(); focusItem(0); }
    if (event.key === 'End') { event.preventDefault(); focusItem(elements.length - 1); }
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key === 'Tab') setOpen(false);
  };

  const position = [align === 'right' ? styles.menuRight : styles.menuLeft, direction === 'up' ? styles.menuUp : ''].join(' ');

  return (
    <div ref={rootRef} className={styles.menuRoot}>
      {trigger({
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': menuId,
        onClick: () => setOpen((value) => !value),
        onKeyDown: (event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        },
      })}
      {open && (
        <div ref={menuRef} id={menuId} role="menu" aria-label={label} className={`${styles.menu} ${position}`} onKeyDown={onMenuKeyDown}>
          {items.map((item, index) => {
            if (item.type === 'separator') return <div key={index} role="separator" className={styles.menuSeparator} />;
            const className = `${styles.menuItem} ${item.danger ? styles.menuItemDanger : ''}`;
            if (item.href) {
              return item.external ? (
                <a key={index} role="menuitem" href={item.href} target="_blank" rel="noopener noreferrer" className={className} onClick={() => setOpen(false)}>
                  {item.icon}
                  {item.label}
                </a>
              ) : (
                <Link key={index} role="menuitem" href={item.href} className={className} onClick={() => setOpen(false)}>
                  {item.icon}
                  {item.label}
                </Link>
              );
            }
            return (
              <button
                key={index}
                type="button"
                role="menuitem"
                className={className}
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
