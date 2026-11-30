import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../../../lib/api-client';
import { useRenameWorkspace } from '../hooks/useSession';

/** Rename the workspace. The new name shows in the sidebar as soon as it is saved. */
export function WorkspaceNameForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const id = useId();
  const rename = useRenameWorkspace(workspaceId);
  const [value, setValue] = useState(name);
  const [saved, setSaved] = useState(false);

  const trimmed = value.trim();
  const unchanged = trimmed === name;
  const error = rename.error;
  const message =
    error instanceof ApiError
      ? (error.details?.[0]?.message ?? error.message)
      : error
        ? 'Could not reach the server. Check your connection and try again.'
        : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (trimmed === '' || unchanged) return;
    setSaved(false);
    rename.mutate(trimmed, {
      onSuccess: () => {
        setValue(trimmed);
        setSaved(true);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate className="mt-3 max-w-sm space-y-2">
      <label htmlFor={`${id}-name`} className="field-label">
        Workspace name
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-name`}
          value={value}
          maxLength={120}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          aria-invalid={trimmed === ''}
          aria-describedby={message ? `${id}-error` : undefined}
          className="input min-w-0 flex-1"
        />
        <button
          type="submit"
          disabled={rename.isPending || trimmed === '' || unchanged}
          className="btn btn-secondary"
        >
          {rename.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
      {trimmed === '' && <p className="text-sm text-danger">A name is required.</p>}
      {message && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-success">
          <span aria-hidden>✓ </span>Saved
        </p>
      )}
    </form>
  );
}
