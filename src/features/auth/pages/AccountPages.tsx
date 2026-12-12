import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, type RouteObject } from 'react-router-dom';
import { passwordInputProps, ShowPassword } from '../../../components/ShowPassword';
import { ApiError } from '../../../lib/api-client';
import { confirmEmail, requestPasswordReset, resetPassword } from '../api/auth.api';
import { ResendConfirmation } from '../components/EmailConfirmation';
import { sessionQueryKey, useSession, useSignOut } from '../hooks/useSession';
import { mustConfirmEmail } from '../types';
import { EMAIL_MAX, PASSWORD_MAX, PASSWORD_MIN } from '../../../lib/limits';

// Pages outside the app itself: asking for a reset link, following the two kinds of emailed link,
// waiting for an address to be confirmed, and the goodbye after deleting an account.

function Shell({
  title,
  children,
  homeLink = true,
}: {
  title: string;
  children: ReactNode;
  /** Off where the app cannot be reached yet. */
  homeLink?: boolean;
}) {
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
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="card mt-6 space-y-4 p-6">{children}</div>
      {homeLink && (
        <p className="mt-4 text-sm">
          <Link to="/dashboard" className="link font-medium">
            Go to DevAPI Studio
          </Link>
        </p>
      )}
    </main>
  );
}

const messageFor = (error: unknown) => {
  if (!error) return null;
  if (!(error instanceof ApiError)) return 'Could not reach the server. Check your connection.';
  if (error.status === 429) return 'Too many attempts. Please wait a few minutes and try again.';
  return error.message;
};

/**
 * The token from an emailed link. It sits after "#", is read once, and is then taken out of the
 * address bar so it does not stay in the browser's history.
 */
function useLinkToken(): string | null {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(hash.replace(/^#/, '')).get('token'));
  useEffect(() => {
    if (hash) void navigate(pathname, { replace: true });
  }, [hash, pathname, navigate]);
  return token;
}

function MissingLink() {
  return (
    <p role="alert" className="notice notice-warning">
      This page needs the link from your email. Open that link again, or ask for a new one.
    </p>
  );
}

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const ask = useMutation({ mutationFn: requestPasswordReset });
  const problem = messageFor(ask.error);

  return (
    <Shell title="Reset your password">
      {ask.isSuccess ? (
        <p role="status">
          If there is an account for that address, a link is on its way. It works once, for 30
          minutes.
        </p>
      ) : (
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            ask.mutate(email.trim());
          }}
          className="space-y-4"
        >
          {problem && (
            <p role="alert" className="notice notice-danger">
              {problem}
            </p>
          )}
          <div>
            <label htmlFor="forgot-email" className="field-label">
              Email
            </label>
            <input
              id="forgot-email"
              maxLength={EMAIL_MAX}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input mt-1"
            />
          </div>
          <button
            type="submit"
            disabled={email.trim() === '' || ask.isPending}
            className="btn btn-primary w-full"
          >
            {ask.isPending ? 'Please wait…' : 'Send a reset link'}
          </button>
        </form>
      )}
    </Shell>
  );
}

function ResetPasswordPage() {
  const token = useLinkToken();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [visible, setVisible] = useState(false);
  const [local, setLocal] = useState<string | null>(null);
  const reset = useMutation({
    mutationFn: resetPassword,
    // The server ended every session, so this browser is signed out too.
    onSuccess: () => queryClient.setQueryData(sessionQueryKey, null),
  });
  const problem = local ?? messageFor(reset.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < PASSWORD_MIN) setLocal(`Use at least ${PASSWORD_MIN} characters.`);
    else if (password.length > PASSWORD_MAX) {
      setLocal(`Use at most ${PASSWORD_MAX} characters.`);
    } else if (password !== again) setLocal('The two passwords are not the same.');
    else {
      setLocal(null);
      reset.mutate({ token: token as string, password });
    }
  }

  return (
    <Shell title="Choose a new password">
      {reset.isSuccess ? (
        <>
          <p role="status">Your password was changed and every device was signed out.</p>
          <Link to="/login" className="btn btn-primary w-full">
            Sign in
          </Link>
        </>
      ) : !token ? (
        <>
          <MissingLink />
          <Link to="/forgot-password" className="link">
            Ask for a new link
          </Link>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {problem && (
            <p role="alert" className="notice notice-danger">
              {problem}
            </p>
          )}
          <div>
            <label htmlFor="new-password" className="field-label">
              New password
            </label>
            <input
              id="new-password"
              {...passwordInputProps(visible)}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="new-password-hint"
              className="input mt-1"
            />
            <p id="new-password-hint" className="field-hint mt-1">
              Use at least {PASSWORD_MIN} characters.
            </p>
          </div>
          <div>
            <label htmlFor="new-password-again" className="field-label">
              New password again
            </label>
            <input
              id="new-password-again"
              {...passwordInputProps(visible)}
              autoComplete="new-password"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
              className="input mt-1"
            />
          </div>
          <ShowPassword checked={visible} onChange={setVisible} label="Show passwords" />
          <button type="submit" disabled={reset.isPending} className="btn btn-primary w-full">
            {reset.isPending ? 'Changing…' : 'Change password'}
          </button>
          {reset.error && (
            <p className="text-sm">
              <Link to="/forgot-password" className="link">
                Ask for a new link
              </Link>
            </p>
          )}
        </form>
      )}
    </Shell>
  );
}

function VerifyEmailPage() {
  const token = useLinkToken();
  const queryClient = useQueryClient();
  const session = useSession();
  // A button rather than confirming on load: a program that only opens links changes nothing.
  const confirm = useMutation({
    mutationFn: confirmEmail,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
  });
  const problem = messageFor(confirm.error);

  if (confirm.isSuccess && session.data) return <Navigate to="/dashboard" replace />;

  return (
    <Shell title="Confirm your email address">
      {confirm.isSuccess ? (
        <>
          <p role="status">Thank you. Your email address is confirmed.</p>
          <Link to="/login" className="btn btn-primary w-full">
            Sign in
          </Link>
        </>
      ) : !token ? (
        <MissingLink />
      ) : (
        <>
          {problem && (
            <p role="alert" className="notice notice-danger">
              {problem} Sign in and use “Send the link again”.
            </p>
          )}
          <button
            type="button"
            disabled={confirm.isPending}
            onClick={() => confirm.mutate(token)}
            className="btn btn-primary w-full"
          >
            {confirm.isPending ? 'Confirming…' : 'Confirm my email address'}
          </button>
        </>
      )}
    </Shell>
  );
}

/**
 * Where a new account waits. It checks again every few seconds, so it moves on by itself once the
 * link is used, even if that happened on another device.
 */
function CheckEmailPage() {
  const session = useSession({ refetchInterval: 5000 });
  const signOut = useSignOut();

  if (session.isPending) {
    return (
      <p role="status" className="p-8 text-fg-secondary">
        Loading…
      </p>
    );
  }
  if (!session.data) return <Navigate to="/login" replace />;
  if (!mustConfirmEmail(session.data)) return <Navigate to="/dashboard" replace />;

  return (
    <Shell title="Check your email" homeLink={false}>
      <p>
        We sent a confirmation link to{' '}
        <strong className="break-all font-semibold">{session.data.user.email}</strong>. Open it to
        finish creating your account.
      </p>
      <p className="field-hint text-sm">
        It can take a minute. Look in your spam folder too. The link works once, for 24 hours.
      </p>
      <ResendConfirmation />
      <button
        type="button"
        onClick={() => void session.refetch()}
        className="btn btn-primary w-full"
      >
        I have confirmed it
      </button>
      <p className="border-t border-line pt-3 text-sm text-fg-secondary">
        Wrong address?{' '}
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
          className="link font-medium"
        >
          Sign out
        </button>{' '}
        and create an account with the right one.
      </p>
    </Shell>
  );
}

function AccountDeletedPage() {
  return (
    <Shell title="Account deleted">
      <p role="status">Your account and everything in it have been deleted.</p>
    </Shell>
  );
}

export const accountRoutes: RouteObject[] = [
  {
    path: '/forgot-password',
    element: <ForgotPasswordPage />,
    handle: { title: 'Forgot your password' },
  },
  {
    path: '/reset-password',
    element: <ResetPasswordPage />,
    handle: { title: 'Choose a new password' },
  },
  { path: '/verify-email', element: <VerifyEmailPage />, handle: { title: 'Confirm your email' } },
  { path: '/check-email', element: <CheckEmailPage />, handle: { title: 'Check your email' } },
  {
    path: '/account-deleted',
    element: <AccountDeletedPage />,
    handle: { title: 'Account deleted' },
  },
];
