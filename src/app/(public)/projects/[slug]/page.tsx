import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TrackedLink } from '@/components/public/TrackedLink';
import { RENDER_QUALITY } from '@/content/images';
import { findProject, marketingHub, youtubeEmbedUrl } from '@/content/marketingHub';
import styles from '../../site.module.css';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = findProject((await params).slug);
  if (!project) return { title: 'Project not found' };
  return {
    title: { absolute: `${project.name} — BAMX Partners Hub` },
    description: `Brochure, payment plan, fact sheet and marketing materials for ${project.name} ${project.descriptor}.`,
    openGraph: { images: [{ url: project.image }] },
  };
}

export default async function ProjectPage({ params }: Props) {
  const project = findProject((await params).slug);
  if (!project) notFound();
  const video = youtubeEmbedUrl(project.youtubeUrl);

  return (
    <>
      <section className={`${styles.projectHero} ${styles.reveal}`}>
        <Image src={project.image} alt={`${project.name} project exterior`} fill sizes="100vw" quality={RENDER_QUALITY} preload />
        <Link className={styles.ghostLink} href="/">← &nbsp; ALL PROJECTS</Link>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>BAMX Partners Hub</p>
          <h1>{project.name}</h1>
          <p className={styles.descriptor}>{project.descriptor}</p>
        </div>
      </section>

      <div className={`${styles.content} ${styles.motif} ${styles.motifSide}`}>
        <section aria-labelledby="downloads-title">
          <div className={styles.sectionHeading}>
            <h2 id="downloads-title">Downloads</h2>
            <p className={styles.updated}>Last updated · {project.updatedOn}</p>
          </div>
          <div className={`${styles.downloadGrid} ${project.downloads.length === 2 ? styles.downloadGridTwo : ''}`}>
            {project.downloads.map((download) => (
              <TrackedLink
                key={download.title}
                external
                href={download.url}
                className={styles.downloadCard}
                event="material_click"
                params={{ project_name: project.name, material_name: download.title }}
              >
                <span className={styles.downloadType}>{download.type}</span>
                <h3>{download.title}</h3>
                <span className={styles.downloadAction} aria-hidden="true">↓</span>
              </TrackedLink>
            ))}
          </div>
        </section>

        {video && (
          <section className={styles.videoSection} aria-labelledby="video-title">
            <div className={styles.sectionHeading}>
              <h2 id="video-title">Project video</h2>
              <p className={styles.updated}>Official presentation</p>
            </div>
            <div className={styles.videoFrame}>
              <iframe
                src={video}
                title={`${project.name} — project video`}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          </section>
        )}

        <p className={styles.support}>
          Need help with these materials? Contact <a href={`mailto:${marketingHub.supportEmail}`}>{marketingHub.supportEmail}</a>
        </p>
      </div>
    </>
  );
}
