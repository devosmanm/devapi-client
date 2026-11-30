import { useState, type FormEvent } from 'react';
import { ApiError } from '../../../lib/api-client';

type Props = {
  label: string;
  initialValue?: string;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (name: string) => void;
  onCancel: () => void;
};

/** A small named-input form used for creating and renaming collections and folders. */
export function InlineNameForm({
  label,
  initialValue = '',
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: Props) {
  const [name, setName] = useState(initialValue);
  const message =
    error instanceof ApiError
      ? (error.details?.[0]?.message ?? error.message)
      : error
        ? 'Could not reach the server. Try again.'
        : null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim() !== '') onSubmit(name.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="mt-1 space-y-2" noValidate>
      <label className="field-label text-xs">
        {label}
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          className="input input-sm mt-0.5 text-sm font-normal"
        />
      </label>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending || name.trim() === ''}
          className="btn btn-primary btn-sm"
        >
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
