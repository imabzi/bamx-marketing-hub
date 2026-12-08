import { z } from 'zod';
import { CONTENT_STATUSES, hostMatches, ROLES, SLUG_MAX, SLUG_PATTERN, SOCIAL_PLATFORM_HOSTS, SOCIAL_PLATFORMS } from './domain';
import { youtubeVideoId } from './youtube';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .nullish()
    .transform((value) => (value ? value : null));

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'URL slug is required')
  .max(SLUG_MAX, `Must be at most ${SLUG_MAX} characters`)
  .regex(SLUG_PATTERN, 'Use lowercase letters, numbers and single hyphens only');

const publicationDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .nullish()
  .transform((value) => (value ? new Date(`${value}T00:00:00.000Z`) : null));

export const publicationFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160, 'Must be at most 160 characters'),
  subtitle: optionalText(200),
  issue: optionalText(120),
  description: optionalText(4000),
  collectionId: z.string().trim().max(40).nullish().transform((value) => value || null),
  publicationDate,
  language: z.string().trim().min(2).max(12),
  slug: slugSchema,
  allowDownload: z.boolean(),
  listed: z.boolean(),
});

export const createPublicationSchema = publicationFieldsSchema.extend({
  uploadId: z.string().min(1),
  publish: z.boolean().default(false),
});

export const updatePublicationSchema = publicationFieldsSchema.partial();

export const statusActionSchema = z.object({
  action: z.enum(['publish', 'unpublish', 'archive', 'restore']),
});

export const collectionSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  slug: slugSchema,
  description: optionalText(1000),
});

export const memberCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address').max(200),
  name: optionalText(120),
  role: z.enum(ROLES),
});

export const memberUpdateSchema = z.object({ role: z.enum(ROLES) });

const hexColor = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #9a6a46');

export const settingsSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required').max(120),
  publicBaseUrl: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((value) => (value ? value.replace(/\/+$/, '') : null))
    .refine((value) => !value || /^https?:\/\/[^\s/]+(\/[^\s]*)?$/.test(value), 'Use a full URL like https://publications.bamx.com'),
  defaultAllowDownload: z.boolean(),
  defaultListed: z.boolean(),
  defaultLanguage: z.string().trim().min(2).max(12),
  analyticsEnabled: z.boolean(),
  accentColor: hexColor,
  viewerBackground: hexColor,
  allowedEmailDomains: z
    .array(z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Enter domains like bamx.com'))
    .max(20),
  autoJoinRole: z.enum(ROLES),
});

/* ---------- Podcasts & social posts ---------- */

const httpsUrl = z.string().trim().max(500, 'Must be at most 500 characters').url('Enter a full link starting with https://');

export const podcastSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160, 'Must be at most 160 characters'),
  slug: slugSchema,
  subtitle: optionalText(200),
  guest: optionalText(160),
  description: optionalText(2000),
  youtubeUrl: httpsUrl
    .refine((value) => youtubeVideoId(value) !== null, 'Paste a YouTube video link (youtube.com/watch?v=…, youtu.be/…, or /shorts/…)')
    .nullish()
    .or(z.literal(''))
    .transform((value) => value || null),
  publicationDate,
  status: z.enum(CONTENT_STATUSES),
});

export const socialPostSchema = z
  .object({
    platform: z.enum(SOCIAL_PLATFORMS),
    title: optionalText(160),
    caption: optionalText(500),
    externalUrl: httpsUrl,
    publicationDate,
    status: z.enum(CONTENT_STATUSES),
  })
  .refine((post) => hostMatches(post.externalUrl, SOCIAL_PLATFORM_HOSTS[post.platform]), {
    path: ['externalUrl'],
    message: 'The link must be an https:// link to a post on the selected platform',
  });

/** Quick status changes from the admin lists. */
export const contentStatusSchema = z.object({ status: z.enum(CONTENT_STATUSES) });
