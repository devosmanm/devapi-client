import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { passwordInputProps, ShowPassword } from '../../../components/ShowPassword';
import { ApiError } from '../../../lib/api-client';
import {
  disableTwoStep,
  enableTwoStep,
  fetchTwoStep,
  renewRecoveryCodes,
  startTwoStep,
} from '../api/auth.api';
import { sessionQueryKey, useSession } from '../hooks/useSession';
import { HelpTip } from '../../help';

const statusKey = ['auth', 'two-step'] as const;

const messageFor = (error: unknown) => {
  if (!error) return null;
  if (!(error instanceof ApiError)) return 'Could not reach the server. Check your connection.';
  if (error.status === 429) return error.message;
  return error.details?.[0]?.message ?? error.message;
};

function Problem({ error }: { error: unknown }) {
  const message = messageFor(error);
  return message ? (
    <p role="alert" className="notice notice-danger">
      {message}
    </p>
  ) : null;
}

/** Asks for the password before a change, with Cancel. */
function PasswordStep({
  button,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  button: string;
  pending: boolean;
  error: unknown;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (password !== '') onSubmit(password);
      }}
      noValidate
      className="mt-3 max-w-sm space-y-3"
    >
      <Problem error={error} />
      <div>
        <label htmlFor={id} className="field-label">
          Your password
        </label>
        <input
          id={id}
          {...passwordInputProps(visible)}
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="input mt-1"
        />
      </div>
      <ShowPassword checked={visible} onChange={setVisible} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={password === '' || pending} className="btn btn-primary">
          {pending ? 'Please wait…' : button}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Backup codes, shown once: the server keeps only their hashes. */
function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 space-y-3">
      <p className="notice notice-warning text-sm">
        Save these backup codes now, somewhere safe. They are not shown again. Each one signs you in
        once if you cannot get the email.
      </p>
      <ul aria-label="Backup codes" className="grid max-w-sm grid-cols-2 gap-2">
        {codes.map((code) => (
          <li
            key={code}
            className="rounded-md border border-line bg-surface-subtle px-2 py-1 text-center font-mono text-sm"
          >
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(codes.join('\n')).then(() => setCopied(true));
          }}
          className="btn btn-secondary"
        >
          Copy codes
        </button>
        <button type="button" onClick={onDone} className="btn btn-primary">
          I have saved them
        </button>
        {copied && (
          <span role="status" className="text-sm">
            Copied.
          </span>
        )}
      </div>
    </div>
  );
}

type Step = 'idle' | 'enable' | 'disable' | 'renew';

/** Settings: switch two-step sign-in on and off, and manage backup codes. */
export function TwoStepSection() {
  const id = useId();
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const offered = Boolean(session?.email?.enabled || session?.user.twoFactorEnabled);
  const status = useQuery({ queryKey: statusKey, queryFn: fetchTwoStep, enabled: offered });
  const [step, setStep] = useState<Step>('idle');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: statusKey });
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  };
  const start = useMutation({
    mutationFn: startTwoStep,
    onSuccess: (result) => setChallenge(result.challenge),
  });
  const enable = useMutation({
    mutationFn: enableTwoStep,
    onSuccess: (result) => {
      setCodes(result.recoveryCodes);
      refresh();
    },
  });
  const disable = useMutation({
    mutationFn: disableTwoStep,
    onSuccess: () => {
      close();
      refresh();
    },
  });
  const renew = useMutation({
    mutationFn: renewRecoveryCodes,
    onSuccess: (result) => {
      setCodes(result.recoveryCodes);
      refresh();
    },
  });

  function close() {
    setStep('idle');
    setChallenge(null);
    setCode('');
    setCodes(null);
    start.reset();
    enable.reset();
    disable.reset();
    renew.reset();
  }

  if (!offered) return null;
  const on = status.data?.enabled ?? session?.user.twoFactorEnabled ?? false;
  const needsConfirmation = !on && session?.user.emailVerified === false;

  return (
    <section aria-labelledby={`${id}-heading`} className="card max-w-2xl p-5">
      <div className="flex items-center gap-2">
        <h2 id={`${id}-heading`} className="text-base font-semibold">
          Two-step sign-in
        </h2>
        <HelpTip topic="two-step" />
      </div>
      <p className="mt-2 text-sm text-fg-secondary">
        After your password, we email you a code. Someone who only knows your password cannot sign
        in. Keep your email account well protected.
      </p>
      <p className="mt-2 text-sm font-medium">
        {on ? (
          <>
            <span aria-hidden className="text-success">
              ✓{' '}
            </span>
            Two-step sign-in is on.
            {status.data && ` Backup codes left: ${status.data.recoveryCodesLeft}.`}
          </>
        ) : (
          'Two-step sign-in is off.'
        )}
      </p>

      {codes ? (
        <BackupCodes codes={codes} onDone={close} />
      ) : step === 'idle' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {on ? (
            <>
              <button type="button" onClick={() => setStep('renew')} className="btn btn-secondary">
                New backup codes
              </button>
              <button
                type="button"
                onClick={() => setStep('disable')}
                className="btn btn-danger-outline"
              >
                Turn off
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={needsConfirmation}
                onClick={() => setStep('enable')}
                className="btn btn-primary"
              >
                Turn on
              </button>
              {needsConfirmation && (
                <p className="w-full text-sm text-fg-secondary">
                  Confirm your email address first.
                </p>
              )}
            </>
          )}
        </div>
      ) : step === 'enable' && challenge ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            enable.mutate({ challenge, code: code.trim() });
          }}
          noValidate
          className="mt-3 max-w-sm space-y-3"
        >
          <Problem error={enable.error} />
          <p className="text-sm">We emailed you a 6-digit code. Enter it to switch this on.</p>
          <div>
            <label htmlFor={`${id}-code`} className="field-label">
              Code from the email
            </label>
            <input
              id={`${id}-code`}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={10}
              className="input input-mono mt-1"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={code.trim() === '' || enable.isPending}
              className="btn btn-primary"
            >
              {enable.isPending ? 'Checking…' : 'Switch it on'}
            </button>
            <button type="button" onClick={close} className="btn btn-secondary">
              Cancel
            </button>
          </div>
        </form>
      ) : step === 'enable' ? (
        <PasswordStep
          button="Send me a code"
          pending={start.isPending}
          error={start.error}
          onSubmit={(password) => start.mutate(password)}
          onCancel={close}
        />
      ) : step === 'disable' ? (
        <PasswordStep
          button="Turn off two-step sign-in"
          pending={disable.isPending}
          error={disable.error}
          onSubmit={(password) => disable.mutate(password)}
          onCancel={close}
        />
      ) : (
        <PasswordStep
          button="Make new codes"
          pending={renew.isPending}
          error={renew.error}
          onSubmit={(password) => renew.mutate(password)}
          onCancel={close}
        />
      )}
    </section>
  );
}
