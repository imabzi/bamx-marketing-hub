import Image from 'next/image';
import styles from '@/app/(public)/site.module.css';
import type { SocialPlaceholder } from '@/content/homepagePlaceholders';
import { LOGO, RENDER_QUALITY } from '@/content/images';
import type { PublicSocialCard } from '@/lib/content';
import { SOCIAL_PLATFORM_LABEL, type SocialPlatform } from '@/lib/domain';

export function PlatformIcon({ platform }: { platform: SocialPlatform }) {
  if (platform === 'INSTAGRAM') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={styles.platformIcon}>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.4" cy="6.6" r="1" className={styles.platformDot} />
      </svg>
    );
  }
  return <span className={styles.platformText} aria-hidden="true">{SOCIAL_PLATFORM_LABEL[platform]}</span>;
}

const IMAGE_SIZES = '(max-width: 560px) 62vw, (max-width: 840px) 42vw, (max-width: 1200px) 30vw, 330px';

/** A published post: the image is the hero; the card opens the original post in a new tab. */
export function SocialCard({ post }: { post: PublicSocialCard }) {
  const platform = SOCIAL_PLATFORM_LABEL[post.platform];
  const text = post.title || post.caption;
  return (
    <a href={post.externalUrl} target="_blank" rel="noopener noreferrer" className={styles.socialCard} draggable={false}>
      <span className={styles.socialImage}>
        {post.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${post.imageUrl}&w=640`}
            srcSet={[320, 480, 640, 960].map((w) => `${post.imageUrl}&w=${w} ${w}w`).join(', ')}
            sizes={IMAGE_SIZES}
            alt={post.caption ? `${platform} post: ${post.caption.slice(0, 120)}` : `${platform} post`}
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        )}
      </span>
      <span className={styles.socialMeta}>
        <span className={styles.socialPlatform}>
          <PlatformIcon platform={post.platform} />
          {platform}
        </span>
        {text && <span className={styles.socialCaption}>{text}</span>}
        <span className={styles.socialOpen}>View post <span aria-hidden="true">↗</span><span className="visually-hidden"> (opens {platform} in a new tab)</span></span>
      </span>
    </a>
  );
}

/**
 * Template card shown while no post is published: existing BAMX project imagery,
 * linking only to the official BAMX Instagram profile (never to an invented post).
 */
export function SocialPlaceholderCard({ placeholder, profileUrl, handle }: { placeholder: SocialPlaceholder; profileUrl: string; handle: string }) {
  return (
    <a href={profileUrl} target="_blank" rel="noopener noreferrer" className={`${styles.socialCard} ${styles.socialPlaceholder}`} draggable={false}>
      <span className={styles.socialImage}>
        {placeholder.image ? (
          <Image
            src={placeholder.image}
            alt=""
            fill
            sizes="(max-width: 760px) 62vw, (max-width: 1200px) 33vw, 320px"
            quality={RENDER_QUALITY}
            draggable={false}
          />
        ) : (
          <span className={styles.socialBrandTile} aria-hidden="true">
            <Image src={LOGO.src} alt="" width={LOGO.width} height={LOGO.height} sizes="150px" quality={RENDER_QUALITY} />
            <span>{handle}</span>
          </span>
        )}
      </span>
      <span className={styles.socialMeta}>
        <span className={styles.socialPlatform}>
          <PlatformIcon platform="INSTAGRAM" />
          Instagram · {handle}
        </span>
        <span className={styles.socialCaption}>{placeholder.label}{placeholder.caption ? ` — ${placeholder.caption}` : ''}</span>
        <span className={styles.socialOpen}>Follow on Instagram <span aria-hidden="true">↗</span><span className="visually-hidden"> (opens Instagram in a new tab)</span></span>
      </span>
    </a>
  );
}
