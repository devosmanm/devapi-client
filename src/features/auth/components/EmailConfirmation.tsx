import { useMutation } from '@tanstack/react-query';
import { ApiError } from '../../../lib/api-client';
import { requestEmailConfirmation } from '../api/auth.api';
import { useSession } from '../hooks/useSession';

/** "Send the link again", with what happened. */
export function ResendConfirmation() {
  const resend = useMutation({ mutationFn: requestEmailConfirmation });
  const problem =
    resend.error instanceof ApiError
      ? resend.error.message
      : resend.error
        ? 'Could not reach the server. Try again.'
        : null;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={resend.isPending || resend.isSuccess}
        onClick={() => resend.mutate()}
        className="btn btn-secondary btn-sm"
      >
        {resend.isPending ? 'Sending…' : 'Send the link again'}
      </button>
      {resend.isSuccess && (
        <span role="status" className="text-sm">
          Sent. Check your inbox.
        </span>
      )}
      {problem && (
        <span role="alert" className="text-sm text-danger">
          {problem}
        </span>
      )}
    </span>
  );
}

/** A reminder under the top bar, only when this server sends mail and the address is unconfirmed. */
export function EmailConfirmationBanner() {
  const { data } = useSession();
  if (!data?.email?.enabled || data.user.emailVerified !== false) return null;

  return (
    <div
      role="region"
      aria-label="Email confirmation"
      className="notice-warning flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-2 text-sm"
    >
      <p className="min-w-0 break-words">
        Confirm your email address <strong className="font-semibold">{data.user.email}</strong>
        {data.email.verificationRequired ? ' to send requests.' : '.'} Open the link we sent you.
      </p>
      <ResendConfirmation />
    </div>
  );
}
