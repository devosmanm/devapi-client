import { useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ModalDialog } from '../../../components/ModalDialog';
import { ApiError } from '../../../lib/api-client';
import { useCollectionActions } from '../hooks/useCollections';
import { containerHref } from './ContainerRow';

// Matches the server's limit (it checks again).
export const MAX_POSTMAN_BYTES = 5 * 1024 * 1024;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** The file as an object, or a plain reason why it cannot be sent. */
async function readFile(file: File): Promise<{ collection: object } | { problem: string }> {
  if (file.size > MAX_POSTMAN_BYTES) {
    return { problem: `${file.name} is larger than the 5 MB limit.` };
  }
  try {
    const parsed: unknown = JSON.parse(await file.text());
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return { collection: parsed };
    }
  } catch {
    // Falls through to the message below.
  }
  return {
    problem: `${file.name} is not a Postman collection. Export one from Postman as "Collection v2.1".`,
  };
}

/**
 * Choose a collection exported from Postman and get a new collection here. The server reads the
 * file: scripts in it are never run, and credentials are encrypted. Afterwards the dialog says
 * what was created and what could not be carried over.
 */
export function ImportPostmanDialog({ onClose }: { onClose: () => void }) {
  const { importPostman } = useCollectionActions();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<{ name: string; collection: object } | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setChosen(null);
    setFileProblem(null);
    importPostman.reset();
    if (!file) return;
    const read = await readFile(file);
    if ('problem' in read) setFileProblem(read.problem);
    else setChosen({ name: file.name, collection: read.collection });
  }

  const problem =
    fileProblem ??
    (importPostman.error instanceof ApiError
      ? importPostman.error.message
      : importPostman.error
        ? 'Could not reach the server. Try again.'
        : null);
  const result = importPostman.data;

  return (
    <ModalDialog label="Import from Postman" role="dialog" wide top onDismiss={onClose}>
      <h2 className="text-lg font-semibold">Import from Postman</h2>
      {result ? (
        <div className="mt-3 space-y-3">
          <p role="status" className="text-sm">
            <span aria-hidden className="text-success">
              ✓{' '}
            </span>
            Imported <strong className="font-semibold">{result.collection.name}</strong>:{' '}
            {plural(result.requestCount, 'request')} in {plural(result.folderCount, 'folder')}.
          </p>
          <div className="max-h-[40vh] space-y-3 overflow-y-auto">
            {result.variables.length > 0 && (
              <div className="text-sm">
                <p>
                  These requests use variables. Add them in{' '}
                  <Link to="/environments" onClick={onClose} className="text-brand-700 underline">
                    Environments
                  </Link>{' '}
                  before sending:
                </p>
                <ul aria-label="Variables used" className="mt-1 flex flex-wrap gap-1.5">
                  {result.variables.map((name) => (
                    <li
                      key={name}
                      className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs"
                    >
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.warnings.length > 0 && (
              <div className="text-sm">
                <p>Some parts could not be carried over:</p>
                <ul aria-label="Notes about the import" className="mt-1 list-disc space-y-1 pl-5">
                  {result.warnings.map((warning) => (
                    <li key={warning} className="break-words">
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                void navigate(containerHref('collection', result.collection.id));
                onClose();
              }}
              className="btn btn-primary"
            >
              Open collection
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (chosen) importPostman.mutate(chosen.collection);
          }}
          className="mt-3 space-y-3"
        >
          <p className="field-hint text-sm">
            Choose a collection exported from Postman (Collection v2.1, a .json file of up to 5 MB).
            It is added as a new collection. Scripts in the file are not run.
          </p>
          <div>
            <label htmlFor="postman-file" className="field-label">
              Collection file
            </label>
            <input
              id="postman-file"
              type="file"
              data-autofocus
              accept=".json,application/json"
              onChange={(event) => void choose(event)}
              aria-invalid={problem !== null}
              aria-describedby={problem ? 'postman-file-error' : undefined}
              className="input mt-1"
            />
            {problem && (
              <p id="postman-file-error" role="alert" className="mt-1 text-sm text-danger">
                {problem}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!chosen || importPostman.isPending}
              className="btn btn-primary"
            >
              {importPostman.isPending ? 'Importing…' : 'Import'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
