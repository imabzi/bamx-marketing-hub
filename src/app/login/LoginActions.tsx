'use client';

import { signIn } from 'next-auth/react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import styles from './login.module.css';

interface Props {
  callbackUrl: string;
  microsoft: boolean;
  /** Administrator password sign-in (ADMIN_LOGIN_EMAIL / ADMIN_PASSWORD_HASH). */
  password: boolean;
  devUsers: { email: string; name: string; role: string }[];
}

function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 21 21" width="16" height="16" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

export function LoginActions({ callbackUrl, microsoft, password, devUsers }: Props) {
  const [pending, setPending] = useState<string | null>(null);

  return (
    <div className={styles.actions}>
      {microsoft && (
        <Button
          variant="primary"
          size="lg"
          className={styles.wide}
          icon={<MicrosoftLogo />}
          loading={pending === 'azure-ad'}
          disabled={pending !== null}
          onClick={() => {
            setPending('azure-ad');
            void signIn('azure-ad', { callbackUrl });
          }}
        >
          Sign in with Microsoft
        </Button>
      )}

      {password && (
        <form
          // POST, so a submit that happens before hydration (slow network, JS blocked) never puts
          // the credentials in the URL, browser history or access logs. The handler below takes over once hydrated.
          method="post"
          className={microsoft ? styles.dev : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            // Read from the form, not React state: values typed before hydration are not in state.
            const data = new FormData(event.currentTarget);
            setPending('password');
            void signIn('password', { email: String(data.get('email') ?? ''), password: String(data.get('password') ?? ''), callbackUrl });
          }}
        >
          {microsoft && <p className={styles.devTitle}>Administrator sign-in</p>}
          <div className={styles.passwordFields}>
            <Field label="E-mail">
              {(props) => <Input {...props} name="email" type="email" autoComplete="username" required />}
            </Field>
            <Field label="Password">
              {(props) => <Input {...props} name="password" type="password" autoComplete="current-password" required />}
            </Field>
            <Button type="submit" variant={microsoft ? 'secondary' : 'primary'} size="lg" className={styles.wide} loading={pending === 'password'} disabled={pending !== null}>
              Sign in
            </Button>
          </div>
        </form>
      )}

      {devUsers.length > 0 && (
        <div className={styles.dev}>
          <p className={styles.devTitle}>Development sign-in</p>
          <p className={styles.devText}>Only available outside production. Choose a seeded user:</p>
          <ul className={styles.devList}>
            {devUsers.map((user) => (
              <li key={user.email}>
                <button
                  type="button"
                  className={styles.devUser}
                  disabled={pending !== null}
                  onClick={() => {
                    setPending(user.email);
                    void signIn('dev', { email: user.email, callbackUrl });
                  }}
                >
                  <span>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </span>
                  <span className={styles.role}>{pending === user.email ? 'Signing in…' : user.role}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
