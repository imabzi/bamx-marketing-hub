'use client';

import { Activity, BookOpen, ExternalLink, FolderOpen, LayoutGrid, LogOut, Menu as MenuIcon, Plus, Settings, Share2, Users, Video, X } from 'lucide-react';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, Suspense, useContext, useState, type ReactNode } from 'react';
import { ButtonLink, IconButton } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { SearchInput } from '@/components/ui/SearchInput';
import { ROLE_LABEL, type Role } from '@/lib/domain';
import type { PermissionSet } from '@/lib/permissions';
import styles from './admin.module.css';

interface ShellContextValue {
  permissions: PermissionSet;
  publicBaseUrl: string;
  role: Role;
}
const ShellContext = createContext<ShellContextValue | null>(null);

/** Permissions of the signed-in member, for hiding controls (the server enforces them). */
export function useShell() {
  const value = useContext(ShellContext);
  if (!value) throw new Error('useShell must be used inside the admin layout');
  return value;
}

interface AdminShellProps {
  workspaceName: string;
  publicBaseUrl: string;
  user: { name: string; email: string; role: Role };
  permissions: PermissionSet;
  children: ReactNode;
}

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutGrid, exact: true },
  { href: '/admin/publications', label: 'Publications', icon: BookOpen },
  { href: '/admin/podcasts', label: 'Podcasts', icon: Video },
  { href: '/admin/social-media', label: 'Social Media', icon: Share2 },
  { href: '/admin/collections', label: 'Collections', icon: FolderOpen },
  { href: '/admin/activity', label: 'Activity', icon: Activity, permission: 'activity.view' as const },
  { href: '/admin/users', label: 'Users & Access', icon: Users, permission: 'members.manage' as const },
  { href: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings.manage' as const },
];

const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

function GlobalSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(pathname === '/admin/publications' ? searchParams.get('q') ?? '' : '');
  // On the library page, follow its search term (e.g. after filters are cleared).
  const libraryQuery = pathname === '/admin/publications' ? searchParams.get('q') ?? '' : null;
  const [syncedQuery, setSyncedQuery] = useState(libraryQuery);
  if (libraryQuery !== syncedQuery) {
    setSyncedQuery(libraryQuery);
    if (libraryQuery !== null) setValue(libraryQuery);
  }

  return (
    <form
      role="search"
      className={styles.search}
      onSubmit={(event) => {
        event.preventDefault();
        const params = new URLSearchParams(pathname === '/admin/publications' ? searchParams.toString() : '');
        if (value.trim()) params.set('q', value.trim());
        else params.delete('q');
        router.push(`/admin/publications${params.size ? `?${params}` : ''}`);
      }}
    >
      <label htmlFor="global-search" className="visually-hidden">Search publications</label>
      <SearchInput id="global-search" placeholder="Search publications, issues, collections…" value={value} onChange={(event) => setValue(event.target.value)} />
    </form>
  );
}

export function AdminShell({ workspaceName, publicBaseUrl, user, permissions, children }: AdminShellProps) {
  const pathname = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  // Close the mobile navigation after every navigation.
  const [navPath, setNavPath] = useState(pathname);
  if (pathname !== navPath) {
    setNavPath(pathname);
    setNavOpen(false);
  }

  const items = NAV.filter((item) => !item.permission || permissions[item.permission]);
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <ShellContext.Provider value={{ permissions, publicBaseUrl, role: user.role }}>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className={styles.shell}>
        <aside className={`${styles.sidebar} ${navOpen ? styles.sidebarOpen : ''}`} aria-label="Admin navigation">
          <div className={styles.sidebarHeader}>
            <Link href="/admin" className={styles.brand}>
              <span className={styles.wordmark}>BAMX</span>
              <span className={styles.product}>Publications</span>
            </Link>
            <IconButton label="Close navigation" className={styles.navClose} onClick={() => setNavOpen(false)}>
              <X />
            </IconButton>
          </div>
          <nav>
            <ul className={styles.nav}>
              {items.map(({ href, label, icon: Icon, exact }) => (
                <li key={href}>
                  <Link href={href} className={styles.navLink} aria-current={isActive(href, exact) ? 'page' : undefined}>
                    <Icon aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className={styles.sidebarFooter}>
            <span className={styles.workspaceLabel}>Workspace</span>
            <span className={styles.workspaceName}>{workspaceName}</span>
          </div>
        </aside>
        {navOpen && <div className={styles.scrim} onClick={() => setNavOpen(false)} aria-hidden="true" />}

        <div className={styles.main}>
          <header className={styles.topbar}>
            <IconButton label="Open navigation" className={styles.navToggle} onClick={() => setNavOpen(true)}>
              <MenuIcon />
            </IconButton>
            <Suspense fallback={<div className={styles.search} />}>
              <GlobalSearch />
            </Suspense>
            <div className={styles.topbarActions}>
              {permissions['publication.create'] && (
                <ButtonLink href="/admin/publications/new" variant="primary" icon={<Plus aria-hidden="true" />} className={styles.newButton}>
                  <span>New publication</span>
                </ButtonLink>
              )}
              <Menu
                label="Account"
                trigger={(props) => (
                  <button type="button" className={styles.userButton} {...props} aria-label={`Account: ${user.name}`}>
                    <span className={styles.avatar} aria-hidden="true">{initials(user.name)}</span>
                    <span className={styles.userText}>
                      <strong>{user.name}</strong>
                      <small>{ROLE_LABEL[user.role]}</small>
                    </span>
                  </button>
                )}
                items={[
                  { label: 'View public site', icon: <ExternalLink />, href: '/', external: true },
                  { type: 'separator' },
                  { label: 'Sign out', icon: <LogOut />, onSelect: () => void signOut({ callbackUrl: '/login' }) },
                ]}
              />
            </div>
          </header>
          <main id="main" className={styles.content} tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}
