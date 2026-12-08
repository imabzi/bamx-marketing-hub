import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ContentRail } from '@/components/public/ContentRail';
import { PodcastCard, PodcastPlaceholderCard } from '@/components/public/PodcastCard';
import { PublicationCard } from '@/components/public/PublicationCard';
import { SocialCard, SocialPlaceholderCard } from '@/components/public/SocialCard';
import { TrackedLink } from '@/components/public/TrackedLink';
import { podcastPlaceholders, socialPlaceholders } from '@/content/homepagePlaceholders';
import { PROJECT_IMAGE_SIZE, RENDER_QUALITY } from '@/content/images';
import { marketingHub } from '@/content/marketingHub';
import { listPublishedPodcasts, listPublishedSocialPosts, safeList } from '@/lib/content';
import { listPublishedPublications } from '@/lib/publicPublications';
import styles from './site.module.css';

// Publishing/unpublishing in the Admin must show up immediately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'BAMX Partners Hub — Marketing Materials' },
  description: 'Official BAMX partner portal for project brochures, factsheets, payment plans and marketing materials — plus BAMX digital publications, Xtalks podcasts and the latest from BAMX on social media.',
};

/**
 * The Marketing Hub content is static, so the home page stays up even if the
 * database is briefly unreachable — the database-driven sections degrade:
 * publications are left out, podcasts/social show their template cards.
 */
export default async function HomePage() {
  const [publicationList, podcastList, socialList] = await Promise.all([
    safeList('publications', () => listPublishedPublications({}, marketingHub.homepagePublicationLimit)),
    safeList('podcasts', () => listPublishedPodcasts(marketingHub.homepageRailLimit)),
    safeList('social posts', () => listPublishedSocialPosts(marketingHub.homepageRailLimit)),
  ]);
  const publications = publicationList.items;
  const failed = publicationList.failed;
  const podcasts = podcastList.items;
  const socialPosts = socialList.items;
  const { companyProfile, social } = marketingHub;

  return (
    <>
      <section className={`${styles.homeHero} ${styles.motif} ${styles.reveal}`}>
        <p className={styles.eyebrow}>Partners Hub</p>
        <h1>Marketing materials</h1>
        <p className={styles.intro}>Select a project to view its latest resources.</p>
        <TrackedLink
          external
          href={companyProfile.url}
          className={styles.profileLink}
          event="material_click"
          params={{ project_name: 'BAMX', material_name: companyProfile.title }}
        >
          <span><small>{companyProfile.label}</small>{companyProfile.title}</span>
          <strong aria-hidden="true">↓</strong>
        </TrackedLink>
        <nav className={styles.projectGrid} aria-label="Choose a project">
          {marketingHub.projects.map((project, index) => (
            <TrackedLink
              key={project.slug}
              href={`/projects/${project.slug}`}
              className={`${styles.projectCard} ${styles.reveal}`}
              style={{ animationDelay: `${index * 0.08}s` }}
              event="project_click"
              params={{ project_name: project.name }}
            >
              <div className={styles.cardVisual}>
                <Image
                  src={project.image}
                  alt={`${project.name} in ${project.location}`}
                  {...PROJECT_IMAGE_SIZE[project.image]}
                  sizes="(max-width: 840px) min(580px, 100vw), 410px"
                  quality={RENDER_QUALITY}
                  loading={index < 3 ? 'eager' : 'lazy'}
                />
                <span className={styles.cardIndex}>0{index + 1}</span>
              </div>
              <div className={styles.cardInfo}>
                <div>
                  <h3>{project.name}</h3>
                  <p>{project.location}</p>
                </div>
                <span className={styles.cardArrow} aria-hidden="true">↗</span>
              </div>
            </TrackedLink>
          ))}
        </nav>
      </section>

      {/* 2 — Publications / magazines (from the database, newest first) */}
      {publications.length > 0 ? (
        <ContentRail
          id="publications"
          variant="publication"
          eyebrow="Digital publications"
          title="BAMX Publications"
          intro="Explore our latest magazines and digital publications."
          itemName="publications"
          viewAll={{ href: '/publications', label: 'View all publications' }}
        >
          {publications.map((publication, index) => (
            <PublicationCard key={publication.slug} publication={publication} priority={index < 4} />
          ))}
        </ContentRail>
      ) : (
        process.env.NODE_ENV !== 'production' && (
          <div className={styles.railSection}>
            <p className={styles.devEmpty}>
              {failed ? (
                <>Development note: publications could not be loaded because the database is unreachable. Start it with <code>npm run db:dev</code>. In production this section is simply hidden.</>
              ) : (
                <>Development note: the Digital Publications section appears here as soon as a publication is published in <Link href="/admin/publications">Admin › Publications</Link>. It is hidden in production while there are none.</>
              )}
            </p>
          </div>
        )
      )}

      {/* 3 — Podcasts (Xtalks). Template cards only while no episode is published. */}
      <ContentRail
        id="podcasts"
        variant="podcast"
        dark
        eyebrow="Xtalks"
        title="BAMX Podcasts"
        intro="Video conversations from the BAMX Xtalks series."
        itemName="episodes"
        viewAll={{ href: '/podcasts', label: 'View all podcasts' }}
        footnote={podcasts.length === 0 ? 'First episodes coming soon.' : undefined}
      >
        {podcasts.length > 0
          ? podcasts.map((podcast) => <PodcastCard key={podcast.id} podcast={podcast} />)
          : podcastPlaceholders.map((placeholder) => <PodcastPlaceholderCard key={placeholder.id} placeholder={placeholder} />)}
      </ContentRail>

      {/* 4 — Social media. Template cards (official profile link) only while no post is published. */}
      <ContentRail
        id="social"
        variant="social"
        eyebrow="Social media"
        title="Latest from BAMX"
        intro={<>Follow <a href={social.instagram.url} target="_blank" rel="noopener noreferrer">{social.instagram.handle}</a> on Instagram.</>}
        itemName="posts"
        viewAll={{ href: '/social-media', label: 'View all' }}
      >
        {socialPosts.length > 0
          ? socialPosts.map((post) => <SocialCard key={post.id} post={post} />)
          : socialPlaceholders.map((placeholder) => (
              <SocialPlaceholderCard key={placeholder.id} placeholder={placeholder} profileUrl={social.instagram.url} handle={social.instagram.handle} />
            ))}
      </ContentRail>
    </>
  );
}
