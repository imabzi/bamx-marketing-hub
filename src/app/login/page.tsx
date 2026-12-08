import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { ROLE_LABEL } from '@/lib/domain';
import { env, microsoftAuthConfigured, passwordAuthConfigured } from '@/lib/env';
import { getCurrentMember } from '@/lib/session';
import { LoginActions } from './LoginActions';
import styles from './login.module.css';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };
export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  NoAccess: 'Your account does not have access to this workspace yet. Ask a BAMX Publications admin to add you.',
  NoEmail: 'Your Microsoft account did not provide an e-mail address.',
  CredentialsSignin: 'That account could not be signed in. Check the e-mail address and password.',
  OAuthSignin: 'Microsoft sign-in could not be started. Please try again.',
  OAuthCallback: 'Microsoft sign-in did not complete. Please try again.',
  AccessDenied: 'Access was denied.',
  SessionRequired: 'Please sign in to continue.',
};

/** Only same-site relative paths are accepted as a post-login destination. */
const safeCallback = (value: string | undefined) => (value && value.startsWith('/') && !value.startsWith('//') ? value : '/admin');

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; callbackUrl?: string }> }) {
  const { error, callbackUrl } = await searchParams;
  const destination = safeCallback(callbackUrl);
  const member = await getCurrentMember();
  if (member && !error) redirect(destination);

  const devUsers = env.devAuthEnabled
    ? await db.workspaceMember.findMany({
        where: { workspace: { slug: env.workspaceSlug } },
        include: { user: { select: { email: true, name: true } } },
        orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      })
    : [];

  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="login-title">
        <div className={styles.brand}>
          <span className={styles.wordmark}>BAMX</span>
          <span className={styles.product}>Publications Hub</span>
        </div>
        <h1 id="login-title" className={styles.title}>Sign in</h1>
        <p className={styles.lede}>The shared BAMX workspace for magazines, reports and brochures.</p>

        {error && ERRORS[error] !== undefined && (
          <p className={styles.error} role="alert">{ERRORS[error]}</p>
        )}
        {error && ERRORS[error] === undefined && (
          <p className={styles.error} role="alert">Sign-in failed. Please try again.</p>
        )}

        <LoginActions
          callbackUrl={destination}
          microsoft={microsoftAuthConfigured}
          password={passwordAuthConfigured}
          devUsers={devUsers.map((m) => ({ email: m.user.email, name: m.user.name || m.user.email, role: ROLE_LABEL[m.role] }))}
        />

        {!microsoftAuthConfigured && !passwordAuthConfigured && !env.devAuthEnabled && (
          <p className={styles.notice}>
            No sign-in method is configured. Set the <code>AUTH_MICROSOFT_*</code> environment variables (see README-DEPLOYMENT.md).
          </p>
        )}
      </section>
    </main>
  );
}
