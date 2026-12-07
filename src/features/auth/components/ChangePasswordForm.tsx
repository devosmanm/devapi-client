import { useId, useState, type FormEvent } from 'react';
import { passwordInputProps, ShowPassword } from '../../../components/ShowPassword';
import { ApiError } from '../../../lib/api-client';
import { useChangePassword } from '../hooks/useSession';
import { PASSWORD_MAX, PASSWORD_MIN } from '../../../lib/limits';

/**
 * Change the password of the signed-in account. The current password is asked for again, the new
 * one is typed twice, and the server ends the account's other sessions. Nothing typed here is ever
 * shown, stored in the browser or sent anywhere except to the server's password endpoint.
 */
export function ChangePasswordForm() {
  const id = useId();
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [done, setDone] = useState(false);
  const [visible, setVisible] = useState(false);
  // Problems found here, before anything is sent.
  const [local, setLocal] = useState<Record<string, string>>({});

  const error = change.error;
  const server = new Map(
    error instanceof ApiError ? (error.details ?? []).map((d) => [d.field, d.message]) : [],
  );
  const problem = (field: string) => local[field] ?? server.get(field);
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

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (current === '') found['currentPassword'] = 'Enter your current password.';
    if (next.length < PASSWORD_MIN)
      found['newPassword'] = `Use at least ${PASSWORD_MIN} characters.`;
    else if (next.length > PASSWORD_MAX) {
      found['newPassword'] = `Use at most ${PASSWORD_MAX} characters.`;
    } else if (next === current) {
      found['newPassword'] = 'Choose a password that is different from the current one.';
    }
    if (again !== next) found['again'] = 'The two new passwords are not the same.';
    setLocal(found);
    setDone(false);
    if (Object.keys(found).length > 0) return;
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent('');
          setNext('');
          setAgain('');
          setVisible(false);
          setDone(true);
        },
      },
    );
  }

  const field = (
    key: string,
    label: string,
    value: string,
    set: (value: string) => void,
    autoComplete: string,
    hint?: string,
  ) => {
    const message = problem(key);
    return (
      <div>
        <label htmlFor={`${id}-${key}`} className="field-label">
          {label}
        </label>
        <input
          id={`${id}-${key}`}
          {...passwordInputProps(visible)}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => {
            set(e.target.value);
            setDone(false);
          }}
          aria-invalid={Boolean(message)}
          aria-describedby={message ? `${id}-${key}-error` : hint ? `${id}-${key}-hint` : undefined}
          className="input mt-1"
        />
        {hint && !message && (
          <p id={`${id}-${key}-hint`} className="field-hint mt-1 text-xs">
            {hint}
          </p>
        )}
        {message && (
          <p id={`${id}-${key}-error`} className="mt-1 text-sm text-danger">
            {message}
          </p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="mt-3 max-w-sm space-y-3">
      {formMessage && (
        <p role="alert" className="notice notice-danger">
          {formMessage}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm text-success">
          <span aria-hidden>✓ </span>Password changed. Your other devices were signed out.
        </p>
      )}
      {field('currentPassword', 'Current password', current, setCurrent, 'current-password')}
      {field(
        'newPassword',
        'New password',
        next,
        setNext,
        'new-password',
        `Use at least ${PASSWORD_MIN} characters.`,
      )}
      {field('again', 'New password again', again, setAgain, 'new-password')}
      <ShowPassword checked={visible} onChange={setVisible} label="Show passwords" />
      <button type="submit" disabled={change.isPending} className="btn btn-secondary">
        {change.isPending ? 'Changing…' : 'Change password'}
      </button>
    </form>
  );
}
