/* ================================================================
   TEMPLATE CONTENT — shown ONLY while nothing is published yet.
   These are not database records and never pretend to be real
   episodes or posts:
   - Podcasts: shown while no podcast is published (Admin › Podcasts).
     They are disabled "Coming soon" cards — no video, no links.
   - Social media: shown while no social post is published
     (Admin › Social Media). They use existing BAMX project imagery
     and link only to the official BAMX Instagram profile.
   As soon as ONE real item is published, its section shows only real
   items and these placeholders disappear automatically.
   ================================================================ */

import { marketingHub } from './marketingHub';

export interface PodcastPlaceholder {
  id: string;
  episode: string;
  title: string;
}

export const podcastPlaceholders: PodcastPlaceholder[] = [
  { id: 'xtalks-placeholder-1', episode: '01', title: 'Xtalks — Episode 01' },
  { id: 'xtalks-placeholder-2', episode: '02', title: 'Xtalks — Episode 02' },
  { id: 'xtalks-placeholder-3', episode: '03', title: 'Xtalks — Episode 03' },
  { id: 'xtalks-placeholder-4', episode: '04', title: 'Xtalks — Episode 04' },
];

export interface SocialPlaceholder {
  id: string;
  /** Existing project imagery under /public (or null for the branded tile). */
  image: string | null;
  label: string;
  caption: string;
}

/** Built from the existing project cards (same images, names and locations). */
export const socialPlaceholders: SocialPlaceholder[] = [
  ...marketingHub.projects.map((project) => ({ id: `social-placeholder-${project.slug}`, image: project.image, label: project.name, caption: project.location })),
  { id: 'social-placeholder-bamx', image: null, label: 'BAMX Developments', caption: 'Official account' },
].slice(0, 4);
