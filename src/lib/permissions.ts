// Role → permission matrix. Used by the UI (to hide controls) AND by every
// server route (to enforce). Hiding a button is never the security boundary.
import type { Role } from './domain';

export type Permission =
  | 'publication.view'
  | 'publication.create'
  | 'publication.edit'
  | 'publication.replacePdf'
  | 'publication.publish'
  | 'publication.archive'
  | 'publication.restore'
  | 'publication.delete'
  | 'publication.downloadOriginal'
  | 'version.restore'
  | 'collection.manage'
  | 'analytics.view'
  | 'activity.view'
  | 'members.manage'
  | 'settings.manage'
  | 'content.manage'
  | 'content.publish'
  | 'content.delete';

const ALL: Role[] = ['ADMIN', 'EDITOR', 'VIEWER'];
const EDITORS: Role[] = ['ADMIN', 'EDITOR'];
const ADMINS: Role[] = ['ADMIN'];

const MATRIX: Record<Permission, Role[]> = {
  'publication.view': ALL,
  'publication.create': EDITORS,
  'publication.edit': EDITORS,
  'publication.replacePdf': EDITORS,
  'publication.publish': EDITORS,
  'publication.archive': EDITORS,
  'publication.restore': ADMINS,
  'publication.delete': ADMINS,
  'publication.downloadOriginal': EDITORS,
  'version.restore': ADMINS,
  'collection.manage': EDITORS,
  'analytics.view': ALL,
  'activity.view': ADMINS,
  'members.manage': ADMINS,
  'settings.manage': ADMINS,
  // Podcasts and social media posts (same rules as publications).
  'content.manage': EDITORS,
  'content.publish': EDITORS,
  'content.delete': ADMINS,
};

export const can = (role: Role, permission: Permission) => MATRIX[permission].includes(role);

export const permissionsFor = (role: Role) =>
  Object.fromEntries((Object.keys(MATRIX) as Permission[]).map((p) => [p, can(role, p)])) as Record<Permission, boolean>;

export type PermissionSet = ReturnType<typeof permissionsFor>;
