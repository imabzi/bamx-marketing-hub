import type { NextConfig } from 'next';

const pdfjsServerFiles = [
  './node_modules/pdfjs-dist/legacy/build/**',
  './node_modules/pdfjs-dist/cmaps/**',
  './node_modules/pdfjs-dist/standard_fonts/**',
  './node_modules/pdfjs-dist/wasm/**',
  './node_modules/pdfjs-dist/iccs/**',
  // PDF.js loads the canvas backend dynamically (not visible to file tracing).
  './node_modules/@napi-rs/**',
];

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  // HTTPS only (browsers ignore this header on plain-HTTP responses, e.g. localhost).
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

const config: NextConfig = {
  // Self-contained server bundle for Docker (`node server.js`).
  output: 'standalone',
  poweredByHeader: false,
  images: {
    // Static brand imagery (/public/marketing) is resized and converted on demand.
    // 85 keeps architectural renders visually identical to the originals (src/content/images.ts).
    qualities: [75, 85],
  },
  // Don't write an AGENTS.md into the repository.
  agentRules: false,
  // Server-side PDF inspection loads these at runtime from node_modules.
  serverExternalPackages: ['pdfjs-dist', '@napi-rs/canvas'],
  outputFileTracingIncludes: {
    // Image optimisation (next/image) uses sharp. On Windows its libvips DLLs sit next to
    // the native module and are not detected by file tracing, so include the whole package.
    '/': ['./node_modules/@img/**/*'],
    '/api/uploads': pdfjsServerFiles,
    // Image upload/resize routes use the native canvas module (loaded dynamically).
    '/api/public/p/[slug]/file': ['./node_modules/@napi-rs/**'],
    '/api/public/podcasts/[id]/thumbnail': ['./node_modules/@napi-rs/**'],
    '/api/public/social-posts/[id]/image': ['./node_modules/@napi-rs/**'],
    '/api/podcasts/[id]/thumbnail': ['./node_modules/@napi-rs/**'],
    '/api/social-posts/[id]/image': ['./node_modules/@napi-rs/**'],
  },
  async redirects() {
    return [
      // Publications used to live at /p/[slug]; links and QR codes already shared keep working.
      { source: '/p/:slug', destination: '/publications/:slug', permanent: true },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // The admin area and sign-in page may only be framed by this site (wizard preview).
      {
        source: '/(admin|login)/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
      { source: '/(admin|login)', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }] },
    ];
  },
};

export default config;
