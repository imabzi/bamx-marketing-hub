// Human-readable activity lines (client-safe).
export interface ActivityView {
  id: string;
  action: string;
  createdAt: string;
  userName: string | null;
  publicationId: string | null;
  publicationTitle: string | null;
  metadata: Record<string, unknown> | null;
}

const quote = (value: unknown) => (value ? `“${String(value)}”` : 'a publication');

export function describeActivity(entry: ActivityView) {
  const who = entry.userName ?? 'Someone';
  const meta = entry.metadata ?? {};
  const title = quote(entry.publicationTitle ?? meta.title);
  switch (entry.action) {
    case 'PUBLICATION_CREATED':
      return `${who} created ${title}`;
    case 'PDF_UPLOADED':
      return `${who} uploaded the PDF for ${title}${meta.pageCount ? ` (${meta.pageCount} pages)` : ''}`;
    case 'PDF_REPLACED':
      return `${who} replaced the PDF of ${title} with version ${meta.versionNumber ?? ''}`.trim();
    case 'PUBLICATION_PUBLISHED':
      return `${who} published ${title}`;
    case 'PUBLICATION_UNPUBLISHED':
      return `${who} unpublished ${title}`;
    case 'PUBLICATION_ARCHIVED':
      return `${who} archived ${title}`;
    case 'PUBLICATION_RESTORED':
      return `${who} restored ${title} from the archive`;
    case 'METADATA_UPDATED': {
      const fields = Array.isArray(meta.fields) ? (meta.fields as string[]).join(', ') : '';
      return `${who} edited ${title}${fields ? ` (${fields})` : ''}`;
    }
    case 'PUBLICATION_DELETED':
      return `${who} permanently deleted ${title}`;
    case 'VERSION_RESTORED':
      return `${who} restored version ${meta.versionNumber ?? ''} of ${title}`;
    case 'COLLECTION_CREATED':
      return `${who} created the collection ${quote(meta.name)}`;
    case 'COLLECTION_UPDATED':
      return `${who} updated the collection ${quote(meta.name)}`;
    case 'COLLECTION_DELETED':
      return `${who} deleted the collection ${quote(meta.name)}`;
    case 'MEMBER_ADDED':
      return meta.via === 'sso-domain'
        ? `${meta.email} joined the workspace as ${String(meta.role ?? '').toLowerCase()}`
        : `${who} added ${meta.email} as ${String(meta.role ?? '').toLowerCase()}`;
    case 'MEMBER_ROLE_CHANGED':
      return `${who} changed ${meta.email}’s role to ${String(meta.role ?? '').toLowerCase()}`;
    case 'MEMBER_REMOVED':
      return `${who} removed ${meta.email} from the workspace`;
    case 'PODCAST_CREATED':
      return `${who} created the podcast ${quote(meta.title)}`;
    case 'PODCAST_UPDATED':
      return `${who} edited the podcast ${quote(meta.title)}`;
    case 'PODCAST_PUBLISHED':
      return `${who} published the podcast ${quote(meta.title)}`;
    case 'PODCAST_UNPUBLISHED':
      return `${who} unpublished the podcast ${quote(meta.title)}`;
    case 'PODCAST_ARCHIVED':
      return `${who} archived the podcast ${quote(meta.title)}`;
    case 'PODCAST_DELETED':
      return `${who} deleted the podcast ${quote(meta.title)}`;
    case 'SOCIAL_POST_CREATED':
      return `${who} added the social post ${quote(meta.title)}`;
    case 'SOCIAL_POST_UPDATED':
      return `${who} edited the social post ${quote(meta.title)}`;
    case 'SOCIAL_POST_PUBLISHED':
      return `${who} published the social post ${quote(meta.title)}`;
    case 'SOCIAL_POST_UNPUBLISHED':
      return `${who} unpublished the social post ${quote(meta.title)}`;
    case 'SOCIAL_POST_ARCHIVED':
      return `${who} archived the social post ${quote(meta.title)}`;
    case 'SOCIAL_POST_DELETED':
      return `${who} deleted the social post ${quote(meta.title)}`;
    case 'SETTINGS_UPDATED':
      return `${who} updated workspace settings`;
    default:
      return `${who} · ${entry.action.toLowerCase().replace(/_/g, ' ')}`;
  }
}
