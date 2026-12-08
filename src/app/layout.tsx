import type { Metadata, Viewport } from 'next';
import './fonts.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'BAMX Marketing Hub', template: '%s · BAMX' },
  description: 'Official BAMX portal for project brochures, factsheets, payment plans, marketing materials and digital publications.',
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23142B33'/%3E%3Cpath d='M9 8l14 16M23 8L9 24' stroke='%23B98266' stroke-width='3.2'/%3E%3C/svg%3E",
  },
};

export const viewport: Viewport = {
  themeColor: '#142B33',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* BAMX brand typefaces are self-hosted (src/app/fonts.css); the Latin files are used on every page. */}
        <link rel="preload" href="/fonts/geist-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/libre-caslon-display-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>{children}</body>
    </html>
  );
}
