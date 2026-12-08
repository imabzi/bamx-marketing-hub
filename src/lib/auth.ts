import type { NextAuthOptions } from 'next-auth';
import AzureADProvider from 'next-auth/providers/azure-ad';
import CredentialsProvider from 'next-auth/providers/credentials';
import { db } from './db';
import { env, microsoftAuthConfigured, passwordAuthConfigured } from './env';
import { verifyPassword } from './password';

const normaliseEmail = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

/**
 * Grants workspace access on SSO sign-in. Existing members are let in; others
 * join automatically only when their e-mail domain is in the workspace's
 * allow-list. Returns null when the user has no access.
 */
async function provisionSsoUser(email: string, name: string | null | undefined) {
  const workspace = await db.workspace.findUnique({ where: { slug: env.workspaceSlug } });
  if (!workspace) return null;

  const user = await db.user.upsert({
    where: { email },
    update: { lastLoginAt: new Date(), ...(name ? { name } : {}) },
    create: { email, name: name ?? null, lastLoginAt: new Date() },
  });

  const member = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
  });
  if (member) return user;

  const domain = email.split('@')[1] ?? '';
  if (!workspace.allowedEmailDomains.map((d) => d.toLowerCase()).includes(domain)) return null;

  await db.workspaceMember.create({ data: { workspaceId: workspace.id, userId: user.id, role: workspace.autoJoinRole } });
  await db.activityLog.create({
    data: { workspaceId: workspace.id, userId: user.id, action: 'MEMBER_ADDED', metadata: { email, role: workspace.autoJoinRole, via: 'sso-domain' } },
  });
  return user;
}

const providers: NextAuthOptions['providers'] = [];

if (microsoftAuthConfigured) {
  providers.push(
    AzureADProvider({
      clientId: env.microsoft.clientId,
      clientSecret: env.microsoft.clientSecret,
      tenantId: env.microsoft.tenantId,
      authorization: { params: { scope: 'openid profile email' } },
      // Own profile mapping: some Entra accounts only expose preferred_username,
      // and we never put the (large) Graph photo into the session cookie.
      profile(profile) {
        return {
          id: profile.sub,
          name: profile.name,
          email: normaliseEmail(profile.email || profile.preferred_username),
          image: null,
        };
      },
    }),
  );
}

if (env.devAuthEnabled) {
  providers.push(
    CredentialsProvider({
      id: 'dev',
      name: 'Development',
      credentials: { email: { label: 'E-mail', type: 'email' } },
      async authorize(credentials) {
        const email = normaliseEmail(credentials?.email);
        if (!email) return null;
        const user = await db.user.findUnique({
          where: { email },
          include: { memberships: { where: { workspace: { slug: env.workspaceSlug } } } },
        });
        if (!user || user.memberships.length === 0) return null;
        await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  );
}

if (passwordAuthConfigured) {
  providers.push(
    CredentialsProvider({
      id: 'password',
      name: 'Password',
      credentials: { email: { label: 'E-mail', type: 'email' }, password: { label: 'Password', type: 'password' } },
      async authorize(credentials) {
        const email = normaliseEmail(credentials?.email);
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        // Always verify (also for a wrong e-mail) so timing reveals nothing.
        const valid = verifyPassword(password, env.passwordLogin.hash);
        if (!valid || !email || email !== env.passwordLogin.email) return null;
        // Only an existing member of this workspace; the role still comes from the database.
        const user = await db.user.findUnique({
          where: { email },
          include: { memberships: { where: { workspace: { slug: env.workspaceSlug } } } },
        });
        if (!user || user.memberships.length === 0) return null;
        await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  );
}

export const authOptions: NextAuthOptions = {
  providers,
  secret: env.authSecret,
  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
  pages: { signIn: '/login', error: '/login' },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === 'dev' || account?.provider === 'password') return true;
      const email = normaliseEmail(user.email);
      if (!email) return '/login?error=NoEmail';
      const granted = await provisionSsoUser(email, user.name);
      return granted ? true : '/login?error=NoAccess';
    },
    async jwt({ token, user, account }) {
      if (account && user) {
        const dbUser = await db.user.findUnique({ where: { email: normaliseEmail(user.email) } });
        token.uid = dbUser?.id;
        token.name = dbUser?.name ?? user.name;
        token.email = dbUser?.email ?? user.email;
        delete token.picture;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) session.user.id = typeof token.uid === 'string' ? token.uid : '';
      return session;
    },
  },
};
