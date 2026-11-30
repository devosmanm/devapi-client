import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../lib/api-client';
import { useSignIn } from '../hooks/useSession';

type Props = { mode: 'login' | 'register' };

const COPY = {
  login: {
    title: 'Sign in',
    submit: 'Sign in',
    alt: { text: 'No account yet?', link: 'Create one', to: '/register' },
    autoComplete: 'current-password',
  },
  register: {
    title: 'Create your account',
    submit: 'Create account',
    alt: { text: 'Already have an account?', link: 'Sign in', to: '/login' },
    autoComplete: 'new-password',
  },
} as const;

export function AuthForm({ mode }: Props) {
  const copy = COPY[mode];
  const signIn = useSignIn(mode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const error = signIn.error;
  const fieldErrors = new Map(
    error instanceof ApiError ? (error.details ?? []).map((d) => [d.field, d.message]) : [],
  );
  const formMessage =
    error instanceof ApiError
      ? error.status === 429
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : error.details?.length
          ? null
          : error.message
      : error
        ? 'Could not reach the server. Check your connection and try again.'
        : null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    signIn.mutate({ email, password });
  }

  return (
    <main className="mx-auto mt-16 max-w-sm p-6">
      <p className="mb-4 flex items-center gap-2 font-semibold text-brand-950">
        <span
          aria-hidden
          className="flex size-7 items-center justify-center rounded-md bg-brand-600 font-mono text-xs font-bold text-white"
        >
          D
        </span>
        DevAPI Studio
      </p>
      <h1 className="text-2xl font-semibold">{copy.title}</h1>

      <form onSubmit={handleSubmit} className="card mt-6 space-y-4 p-6" noValidate>
        {formMessage && (
          <p role="alert" className="notice notice-danger">
            {formMessage}
          </p>
        )}

        <div>
          <label htmlFor="email" className="field-label">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.has('email')}
            aria-describedby={fieldErrors.has('email') ? 'email-error' : undefined}
            className="input mt-1"
          />
          {fieldErrors.has('email') && (
            <p id="email-error" className="mt-1 text-sm text-danger">
              {fieldErrors.get('email')}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete={copy.autoComplete}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={fieldErrors.has('password')}
            aria-describedby={
              [
                mode === 'register' ? 'password-hint' : null,
                fieldErrors.has('password') ? 'password-error' : null,
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
            className="input mt-1"
          />
          {mode === 'register' && (
            <p id="password-hint" className="field-hint mt-1">
              Use at least 12 characters.
            </p>
          )}
          {fieldErrors.has('password') && (
            <p id="password-error" className="mt-1 text-sm text-danger">
              {fieldErrors.get('password')}
            </p>
          )}
        </div>

        <button type="submit" disabled={signIn.isPending} className="btn btn-primary w-full">
          {signIn.isPending ? 'Please wait…' : copy.submit}
        </button>
      </form>

      <p className="mt-4 text-sm text-fg-secondary">
        {copy.alt.text}{' '}
        <Link to={copy.alt.to} className="link font-medium">
          {copy.alt.link}
        </Link>
      </p>
    </main>
  );
}
