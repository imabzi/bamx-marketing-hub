// Server-side configuration, read from environment variables only.
const trimSlash = (value: string) => value.replace(/\/+$/, '');
const flag = (value: string | undefined) => value === 'true' || value === '1';

// On Vercel without APP_URL: the production domain (a custom domain once one is
// assigned, else the .vercel.app one) or, for Preview, the deployment's own URL.
const vercelHost = process.env.VERCEL_ENV === 'production' ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const appUrl = trimSlash(process.env.APP_URL || (vercelHost ? `https://${vercelHost}` : 'http://localhost:3000'));

// next-auth v4 reads NEXTAUTH_URL / NEXTAUTH_SECRET; map from our names. On
// Vercel without an explicit APP_URL, next-auth uses the request's own host, so
// sign-in works on every Preview URL and domain alias.
if (process.env.APP_URL || !process.env.VERCEL) process.env.NEXTAUTH_URL ??= appUrl;
if (process.env.AUTH_SECRET) process.env.NEXTAUTH_SECRET ??= process.env.AUTH_SECRET;

export const env = {
  appUrl,
  publicBaseUrl: trimSlash(process.env.PUBLIC_BASE_URL || appUrl),
  workspaceSlug: process.env.WORKSPACE_SLUG || 'bamx',
  authSecret: process.env.AUTH_SECRET,
  microsoft: {
    clientId: process.env.AUTH_MICROSOFT_CLIENT_ID || '',
    clientSecret: process.env.AUTH_MICROSOFT_CLIENT_SECRET || '',
    tenantId: process.env.AUTH_MICROSOFT_TENANT_ID || '',
  },
  /** Development sign-in can never be active in a production build. */
  devAuthEnabled: flag(process.env.DEV_AUTH_ENABLED) && process.env.NODE_ENV !== 'production',
  maxUploadBytes: Math.max(1, Number(process.env.MAX_UPLOAD_MB || 200)) * 1024 * 1024,
  /** Optional password sign-in for ONE existing member (e.g. before Microsoft SSO is set up). */
  passwordLogin: {
    email: (process.env.ADMIN_LOGIN_EMAIL || '').trim().toLowerCase(),
    hash: process.env.ADMIN_PASSWORD_HASH || '',
  },
};

export const passwordAuthConfigured = Boolean(env.passwordLogin.email && env.passwordLogin.hash.startsWith('scrypt$'));

// A hash written unescaped in a .env file is cut at its first "$" by the .env
// loader (variable expansion), which silently disables password sign-in.
if (env.passwordLogin.email && !passwordAuthConfigured) {
  console.warn(
    '[auth] ADMIN_LOGIN_EMAIL is set but ADMIN_PASSWORD_HASH is missing or malformed, so password sign-in is disabled. ' +
      'In a .env file escape every "$" of the hash as "\\$" (see README-HANDOVER.md › Authentication).',
  );
}

export const microsoftAuthConfigured = Boolean(env.microsoft.clientId && env.microsoft.clientSecret && env.microsoft.tenantId);
