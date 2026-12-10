import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../../lib/api-client';
import { completeSignIn, resendSignInCode } from '../api/auth.api';
import { sessionQueryKey } from '../hooks/useSession';

const messageFor = (error: unknown) => {
  if (!error) return null;
  if (!(error instanceof ApiError)) return 'Could not reach the server. Check your connection.';
  if (error.status === 429) return 'Too many attempts. Please wait a few minutes and try again.';
  return error.message;
};

/** The second step of signing in: the emailed code, or a backup code. */
export function SignInCodeStep({
  challenge,
  codeSent,
  email,
  onBack,
}: {
  challenge: string;
  codeSent: boolean;
  email: string;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const verify = useMutation({
    mutationFn: completeSignIn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      void navigate('/dashboard', { replace: true });
    },
  });
  const resend = useMutation({ mutationFn: resendSignInCode });
  const problem = messageFor(verify.error) ?? messageFor(resend.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    resend.reset();
    verify.mutate({ challenge, code: code.trim() });
  }

  return (
    <form onSubmit={submit} className="card mt-6 space-y-4 p-6" noValidate>
      {problem && (
        <p role="alert" className="notice notice-danger">
          {problem}
        </p>
      )}
      {codeSent ? (
        <p className="text-sm">
          We emailed a 6-digit code to <strong className="break-all font-semibold">{email}</strong>.
          It works for 10 minutes.
        </p>
      ) : (
        <p className="notice notice-warning text-sm">
          We could not send the email. Use one of your backup codes, or try sending again.
        </p>
      )}
      <div>
        <label htmlFor="sign-in-code" className="field-label">
          Code
        </label>
        <input
          id="sign-in-code"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            verify.reset();
          }}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
          maxLength={40}
          aria-describedby="sign-in-code-hint"
          className="input input-mono mt-1"
        />
        <p id="sign-in-code-hint" className="field-hint mt-1">
          The code from the email, or one of your backup codes.
        </p>
      </div>
      <button
        type="submit"
        disabled={code.trim() === '' || verify.isPending}
        className="btn btn-primary w-full"
      >
        {verify.isPending ? 'Checking…' : 'Verify'}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={onBack} className="link">
          Back to sign in
        </button>
        <button
          type="button"
          disabled={resend.isPending}
          onClick={() => {
            verify.reset();
            resend.mutate(challenge);
          }}
          className="link"
        >
          Send a new code
        </button>
      </div>
      {resend.isSuccess && (
        <p role="status" className="text-sm">
          A new code is on its way. Earlier codes no longer work.
        </p>
      )}
    </form>
  );
}
