import { useState, type ChangeEvent } from 'react';
import { ApiError } from '../../../lib/api-client';
import { formatBytes } from '../../../lib/format';
import { useDocumentationActions } from '../hooks/useDocumentation';
import { MAX_DOCUMENT_BYTES } from '../types';
import { ImportReport } from './ImportReport';

type Props = {
  /** Text of the button that saves, for example "Import as revision 2". */
  confirmLabel: string;
  onConfirm: (content: string) => void;
  confirming: boolean;
  /** Why saving is not possible yet for a reason outside this panel (for example, no name). */
  blockedReason?: string | null;
  /** The error from the save call, if any. */
  saveError: unknown;
  idPrefix: string;
};

/**
 * Paste or upload an OpenAPI document, check it, read the report, then confirm. The report is for
 * exactly the text that was checked: any change to the text asks for a new check first.
 */
export function ImportPanel({
  confirmLabel,
  onConfirm,
  confirming,
  blockedReason = null,
  saveError,
  idPrefix,
}: Props) {
  const { check } = useDocumentationActions();
  const [text, setText] = useState('');
  const [checkedText, setCheckedText] = useState<string | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);

  const report = check.data;
  const reportIsCurrent = report !== undefined && checkedText === text;
  const canConfirm = reportIsCurrent && report.valid && !confirming && !blockedReason;

  function edit(next: string) {
    setText(next);
    setFileProblem(null);
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // so choosing the same file again still triggers a change
    if (!file) return;
    if (file.size > MAX_DOCUMENT_BYTES) {
      setFileProblem(
        `${file.name} is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_DOCUMENT_BYTES)}.`,
      );
      return;
    }
    edit(await file.text());
  }

  const saveProblem =
    saveError instanceof ApiError
      ? saveError
      : saveError
        ? new Error('Could not reach the server.')
        : null;

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-text`} className="field-label">
          OpenAPI document (JSON or YAML)
        </label>
        <textarea
          id={`${idPrefix}-text`}
          value={text}
          onChange={(e) => edit(e.target.value)}
          rows={10}
          spellCheck={false}
          placeholder={'openapi: 3.1.0\ninfo:\n  title: My API\n  version: "1.0.0"\npaths: {}'}
          className="input input-mono mt-1"
        />
        <p className="field-hint mt-1 text-xs">
          OpenAPI 3.1 only, up to {formatBytes(MAX_DOCUMENT_BYTES)}. References to other files or
          URLs are never fetched.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="btn btn-secondary btn-sm cursor-pointer">
          Choose a file…
          <input
            type="file"
            accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml"
            onChange={(e) => void chooseFile(e)}
            aria-label="Choose an OpenAPI file"
            className="sr-only"
          />
        </label>
        <button
          type="button"
          disabled={text.trim() === '' || check.isPending}
          onClick={() => {
            setCheckedText(text);
            check.mutate(text);
          }}
          className="btn btn-primary btn-sm"
        >
          {check.isPending ? 'Checking…' : 'Check document'}
        </button>
      </div>

      {fileProblem && (
        <p role="alert" className="notice notice-danger">
          {fileProblem}
        </p>
      )}
      {check.error && (
        <p role="alert" className="notice notice-danger">
          {check.error instanceof ApiError
            ? check.error.message
            : 'Could not reach the server. Try again.'}
        </p>
      )}

      {reportIsCurrent && <ImportReport report={report} />}
      {report !== undefined && !reportIsCurrent && !check.isPending && (
        <p role="status" className="field-hint">
          The text changed since it was checked. Check it again before importing.
        </p>
      )}

      {saveProblem && (
        <div role="alert" className="notice notice-danger">
          <p>{saveProblem.message}</p>
          {saveProblem instanceof ApiError &&
            saveProblem.details &&
            saveProblem.details.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-sm">
                {saveProblem.details.map((detail, index) => (
                  <li key={index}>{detail.message}</li>
                ))}
              </ul>
            )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => onConfirm(text)}
          className="btn btn-primary"
        >
          {confirming ? 'Saving…' : confirmLabel}
        </button>
        {blockedReason && <span className="text-sm text-fg-secondary">{blockedReason}</span>}
        {!blockedReason && !canConfirm && !confirming && (
          <span className="text-sm text-fg-secondary">
            {reportIsCurrent && report.valid ? '' : 'Check the document first.'}
          </span>
        )}
      </div>
    </div>
  );
}
