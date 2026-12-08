/* ================================================================
   BAMX Marketing Hub — project & marketing-material content.
   IT TEAM: update project links in this file only (same role as the
   former marketing.bamx.ae assets/config.js).
   - Replace each url with the direct URL of the approved file/folder.
   - Paste a YouTube *embed* URL in youtubeUrl.
   - Set updatedOn whenever materials are revised.
   Publications are NOT configured here — they come from the database
   (Admin › Publications).
   ================================================================ */

export interface MaterialLink {
  title: string;
  note: string;
  type: 'PDF' | 'FOLDER' | 'LINK';
  url: string;
}

export interface Project {
  slug: string;
  name: string;
  location: string;
  descriptor: string;
  /** Path under /public. */
  image: string;
  updatedOn: string;
  youtubeUrl: string;
  downloads: MaterialLink[];
}

export const marketingHub = {
  supportEmail: 'marketing@bamx.ae',
  companyProfile: {
    label: 'ALL PROJECTS PRESENTATION',
    title: 'Company Profile',
    url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgBQdXZ7LCNBR4sM05tP1cbFAcoDTx3BDl172i_6lj2VIkI?e=1xVMrg',
  },
  /** How many of the latest published publications the home carousel shows. */
  homepagePublicationLimit: 8,
  contact: {
    address: ['12th Floor, The H Dubai Office Tower 1', 'Sheikh Zayed Road, Trade Centre 1, Dubai'],
    phone: '+971 800 2269',
    phoneHref: 'tel:+9718002269',
    email: 'info@bamx.ae',
  },
  companySite: { label: 'BAMX.AE', url: 'https://bamx.ae' },
  /**
   * Official BAMX accounts — exactly as linked from the official website
   * (https://bamx.ae footer). Used for "Follow" links and the Social Media
   * placeholders; individual posts are managed in Admin › Social Media.
   */
  social: {
    instagram: { handle: '@bamxdevelopments', url: 'https://www.instagram.com/bamxdevelopments/' },
    youtube: { handle: '@BamXDevelopments', url: 'https://www.youtube.com/@BamXDevelopments' },
    linkedin: { handle: 'BAMX Developments', url: 'https://www.linkedin.com/company/bamxdevelopments/' },
  },
  /** How many of the latest podcasts / social posts the home carousels show. */
  homepageRailLimit: 12,
  projects: [
    {
      slug: '311-boulevard',
      name: '311 Boulevard',
      location: 'JVC',
      descriptor: 'by BAMX · Jumeirah Village Circle',
      image: '/marketing/311-night.jpg',
      updatedOn: 'September 2026',
      youtubeUrl: 'https://www.youtube.com/embed/v9W-ccyKl7Y?si=G19IkCnLwsxCHhSo',
      downloads: [
        { title: 'Project Brochure', note: 'Complete project overview', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgA_SuqSr85qSpJS4sTpkKnQAVVANW0ypM8kx0TRyeB3ztk?e=0Df3lc' },
        { title: 'Payment Plan', note: 'Latest approved payment options', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgBD6EL_nLKhRoZK2SAloNiwAaGiF7Gf77n-oRW4xpJIw7E?e=xbmhOO' },
        { title: 'Fact Sheet', note: 'Key facts, prices and specifications', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgAI0Bru8GQ4SKpBzyx022c1AYs17NlM6gsHUc_BHWyjevk?e=D22LBi' },
        { title: 'Marketing Materials', note: 'Approved images, videos and artwork', type: 'FOLDER', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgDgn-0Zuuw1QYv_SjWD6a52ARj7EOUFHEnZHv3AvHS8s6E?e=Za019T' },
      ],
    },
    {
      slug: 'x11',
      name: 'X11',
      location: 'Dubai South',
      descriptor: 'by BAMX · Dubai South',
      image: '/marketing/x11-night.jpg',
      updatedOn: 'September 2026',
      youtubeUrl: 'https://www.youtube.com/embed/iIqsfYV135A?si=1nyDZ1C9cS5ngvw8',
      downloads: [
        { title: 'Project Brochure', note: 'Complete project overview', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgAouMlXEokjRJdtDvD0RU5aAUJjUEe0MDS_rQEx19DEcoQ?e=UVJN5q' },
        { title: 'Payment Plan', note: 'Latest approved payment options', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgD6TtB6_E2BRqUQbY4iml2aATRffABL_uB-wAuZnoWNUHA?e=hlMKh5' },
        { title: 'Fact Sheet', note: 'Key facts, prices and specifications', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgBb4bg1ETX7RZ4bTGAOT1ApAaPNIQGfqfxZcDdEg0XSk7I?e=f5ds4H' },
        { title: 'Marketing Materials', note: 'Approved images, videos and artwork', type: 'FOLDER', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgAT_CGSKobhTZSefI9V3LetAYIratVdqMJB0TjaHuuQIQw?e=3NVn2M' },
      ],
    },
    {
      slug: '77-boulevard',
      name: '77 Boulevard',
      location: 'JVC',
      descriptor: 'by BAMX · Jumeirah Village Circle',
      image: '/marketing/77-boulevard.jpg',
      updatedOn: 'September 2026',
      youtubeUrl: 'https://www.youtube.com/embed/ywBuM4I0U_M?si=cUKMkTXRHquUUwW6',
      downloads: [
        { title: 'Project Brochure', note: 'Complete project overview', type: 'PDF', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgBI4vKdtN9sSbjz9iU3Rr9yARhw8BDVG21k0bHZs6m0Adw?e=KNMhmb' },
        { title: 'Marketing Materials', note: 'Images, videos and artwork', type: 'FOLDER', url: 'https://bamreal.sharepoint.com/:f:/s/BamxProject/IgBCEdLjo7JxQpQR6kapfITOAaDYiBXn8PWHTfa983SyLaU?e=fPZpKW' },
      ],
    },
  ] as Project[],
};

export const findProject = (slug: string) => marketingHub.projects.find((project) => project.slug === slug) ?? null;

/** Only real YouTube embed URLs are rendered (same rule as the original site). */
export const youtubeEmbedUrl = (url: string) => (/^https:\/\/www\.youtube\.com\/embed\/[\w-]{11}(?:\?[\w=&-]+)?$/.test(url) ? url : null);
