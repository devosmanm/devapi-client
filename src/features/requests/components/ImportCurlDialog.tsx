import { useState } from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { parseCurl, MAX_CURL_CHARS } from '../import/curl';
import { useRequestTabs } from '../tabs/RequestTabsContext';
import type { RequestFormValues } from '../types';

const EXAMPLE = `curl -X POST https://api.example.com/users \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  -d '{"name": "Ada"}'`;

/**
 * Paste a cURL command (for example from a browser's "Copy as cURL (bash)" or an API's docs) and
 * get a new, unsaved request. Nothing is sent or saved by importing: the request opens as a draft
 * that you can read, change and save, and credentials in it are encrypted when it is saved.
 */
export function ImportCurlDialog({ onClose }: { onClose: () => void }) {
  const { newDraft } = useRequestTabs();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  // An import with notes is shown first, so the user sees what could not be carried over.
  const [pending, setPending] = useState<{
    values: RequestFormValues;
    warnings: string[];
  } | null>(null);

  function open(values: RequestFormValues) {
    newDraft(null, values);
    onClose();
  }

  function submit() {
    const result = parseCurl(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    if (result.warnings.length === 0) open(result.values);
    else setPending({ values: result.values, warnings: result.warnings });
  }

  return (
    <ModalDialog label="Import from cURL" role="dialog" wide top onDismiss={onClose}>
      <h2 className="text-lg font-semibold">Import from cURL</h2>
      {pending ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm">
            <span aria-hidden className="text-success">
              ✓{' '}
            </span>
            Imported <strong className="font-semibold">{pending.values.name}</strong>. Some parts
            could not be carried over:
          </p>
          <ul aria-label="Notes about the import" className="list-disc space-y-1 pl-5 text-sm">
            {pending.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPending(null)} className="btn btn-secondary">
              Back
            </button>
            <button
              type="button"
              data-autofocus
              onClick={() => open(pending.values)}
              className="btn btn-primary"
            >
              Open request
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="mt-3 space-y-3"
        >
          <p className="field-hint text-sm">
            Paste a cURL command. It opens as a new request that you can check before saving.
            Nothing is sent until you press Send.
          </p>
          <div>
            <label htmlFor="curl-command" className="field-label">
              cURL command
            </label>
            <textarea
              id="curl-command"
              data-autofocus
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
              }}
              rows={8}
              maxLength={MAX_CURL_CHARS}
              spellCheck={false}
              placeholder={EXAMPLE}
              aria-invalid={error !== null}
              aria-describedby={error ? 'curl-command-error' : undefined}
              className="input input-mono mt-1"
            />
            {error && (
              <p id="curl-command-error" role="alert" className="mt-1 text-sm text-danger">
                {error}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Import
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
