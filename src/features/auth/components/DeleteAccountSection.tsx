import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { passwordInputProps, ShowPassword } from '../../../components/ShowPassword';
import { ApiError } from '../../../lib/api-client';
import { deleteAccount } from '../api/auth.api';
import { sessionQueryKey, useSession } from '../hooks/useSession';
import { HelpTip } from '../../help';

const WORD = 'DELETE';

/** What this browser remembered for the account's workspaces: ids only, but they should go too. */
function forgetBrowserState(workspaceIds: string[]) {
  try {
    for (const id of workspaceIds) {
      window.localStorage.removeItem(`devapi.openTabs.${id}`);
      window.localStorage.removeItem(`devapi.activeEnvironment.${id}`);
    }
  } catch {
    // Storage can be blocked; then nothing was remembered.
  }
}

/** Permanent account deletion: opened on purpose, then the password and the word DELETE. */
export function DeleteAccountSection() {
  const id = useId();
  const { data } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [visible, setVisible] = useState(false);

  const remove = useMutation({
    mutationFn: deleteAccount,
    onSuccess: async () => {
      const workspaces = data?.workspaces.map((workspace) => workspace.id) ?? [];
      // Leave the signed-in screens first, then drop everything cached for the deleted account.
      await navigate('/account-deleted', { replace: true });
      forgetBrowserState(workspaces);
      queryClient.clear();
      queryClient.setQueryData(sessionQueryKey, null);
    },
  });

  const error = remove.error;
  const fieldError =
    error instanceof ApiError ? error.details?.find((d) => d.field === 'password')?.message : null;
  const formError =
    error && !fieldError
      ? error instanceof ApiError
        ? error.status === 429
          ? 'Too many attempts. Please wait a few minutes and try again.'
          : error.message
        : 'Could not reach the server. Nothing was deleted if the request did not arrive.'
      : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== '' && word === WORD) remove.mutate({ password, confirmation: word });
  }

  function close() {
    setOpen(false);
    setPassword('');
    setWord('');
    setVisible(false);
    remove.reset();
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="card max-w-2xl p-5">
      <div className="flex items-center gap-2">
        <h2 id={`${id}-heading`} className="text-base font-semibold">
          Delete account
        </h2>
        <HelpTip topic="delete-account" />
      </div>
      <p className="mt-2 text-sm text-fg-secondary">
        Permanently deletes your account and everything in your workspace: collections, requests,
        environments and history. This cannot be undone, and there is no backup you can restore from
        here.
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="btn btn-danger-outline mt-3">
          Delete my account…
        </button>
      ) : (
        <form onSubmit={submit} noValidate className="mt-3 max-w-sm space-y-3">
          {formError && (
            <p role="alert" className="notice notice-danger">
              {formError}
            </p>
          )}
          <div>
            <label htmlFor={`${id}-password`} className="field-label">
              Your password
            </label>
            <input
              id={`${id}-password`}
              {...passwordInputProps(visible)}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? `${id}-password-error` : undefined}
              className="input mt-1"
            />
            {fieldError && (
              <p id={`${id}-password-error`} role="alert" className="mt-1 text-sm text-danger">
                {fieldError}
              </p>
            )}
          </div>
          <ShowPassword checked={visible} onChange={setVisible} />
          <div>
            <label htmlFor={`${id}-word`} className="field-label">
              Type {WORD} to confirm
            </label>
            <input
              id={`${id}-word`}
              maxLength={WORD.length}
              value={word}
              onChange={(e) => setWord(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="input mt-1"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={password === '' || word !== WORD || remove.isPending}
              className="btn btn-danger"
            >
              {remove.isPending ? 'Deleting…' : 'Delete account permanently'}
            </button>
            <button type="button" onClick={close} className="btn btn-secondary">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
