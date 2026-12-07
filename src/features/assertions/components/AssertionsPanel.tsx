import { useState, type KeyboardEvent } from 'react';
import { StatusBadge } from '../../../components/StatusBadge';
import { ApiError } from '../../../lib/api-client';
import { formatDuration } from '../../../lib/format';
import { useAssertions, useRunTest, useSaveAssertions } from '../hooks/useAssertions';
import {
  describeAssertion,
  fromDto,
  needsValue,
  newRow,
  OPERATOR_LABELS,
  OPERATORS,
  signature,
  toInput,
  TYPE_LABELS,
  validateRows,
  withType,
  type DraftRow,
  type ValueKind,
} from '../rows';
import {
  MAX_ASSERTIONS,
  type AssertionDto,
  type AssertionOperator,
  type AssertionResult,
  type AssertionType,
  type TestRun,
} from '../types';
import { HEADER_NAME_MAX, JSON_PATH_MAX } from '../../../lib/limits';

const RESULT_STYLE: Record<AssertionResult['status'], { label: string; className: string }> = {
  passed: { label: 'Passed', className: 'bg-success-soft text-success' },
  failed: { label: 'Failed', className: 'bg-danger-soft text-danger' },
  error: { label: 'Could not check', className: 'bg-warning-soft text-warning' },
  skipped: { label: 'Skipped', className: 'bg-surface-muted text-fg-secondary' },
};

type Props = {
  requestId: string;
  /** The environment chosen for this editor, used when the test runs. */
  environmentId: string | undefined;
  /** True while the request itself has unsaved edits: a test runs the SAVED version. */
  requestHasUnsavedChanges: boolean;
};

/**
 * Assertions of one saved request: edit them, save them, run them. The server runs the saved
 * request through its usual secured pipeline and returns one result per assertion.
 */
export function AssertionsPanel({ requestId, environmentId, requestHasUnsavedChanges }: Props) {
  const query = useAssertions(requestId);
  const run = useRunTest(requestId);

  if (query.isPending) {
    return (
      <p role="status" className="text-fg-secondary">
        Loading tests…
      </p>
    );
  }
  if (query.error) {
    return (
      <div role="alert" className="notice notice-danger">
        <p>Could not load the tests of this request.</p>
        <button
          type="button"
          className="link mt-1 font-medium"
          onClick={() => void query.refetch()}
        >
          Retry
        </button>
      </div>
    );
  }
  // Remounting on every saved version resets the editor to what the server now holds.
  const saved = query.data;
  return (
    <AssertionsEditor
      key={saved.map((a) => a.id).join(',')}
      requestId={requestId}
      saved={saved}
      environmentId={environmentId}
      requestHasUnsavedChanges={requestHasUnsavedChanges}
      run={run}
    />
  );
}

function AssertionsEditor({
  requestId,
  saved,
  environmentId,
  requestHasUnsavedChanges,
  run,
}: Props & { saved: AssertionDto[]; run: ReturnType<typeof useRunTest> }) {
  const save = useSaveAssertions(requestId);
  const initialRows = saved.map(fromDto);
  const [rows, setRows] = useState<DraftRow[]>(initialRows);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const dirty = signature(rows) !== signature(initialRows);
  const clientErrors = validateRows(rows);
  // Server messages apply only to what was sent, and clear when the user edits again.
  const serverErrors: Record<string, string> =
    save.error instanceof ApiError && submitted === signature(rows)
      ? Object.fromEntries(
          (save.error.details ?? []).map((d) => [
            d.field.replace(/\.(path|name)$/, '.target'),
            d.message,
          ]),
        )
      : {};
  const errors = { ...serverErrors, ...clientErrors };
  const problemCount = Object.keys(clientErrors).length;
  const generalError =
    save.error instanceof ApiError
      ? save.error.details?.length
        ? null
        : save.error.message
      : save.error
        ? 'Could not reach the server. Your changes are still here; try again.'
        : null;

  const update = (key: string, patch: Partial<DraftRow>) =>
    setRows((previous) => previous.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  function onSave() {
    if (problemCount > 0 || !dirty) return;
    setSubmitted(signature(rows));
    save.mutate(rows.map(toInput));
  }

  // Enter inside a field must not save the whole request (this panel sits inside its form).
  const stopEnter = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName !== 'BUTTON') {
      event.preventDefault();
    }
  };

  const hasEnabledSaved = saved.some((a) => a.enabled);
  const canRun = !dirty && hasEnabledSaved && !run.isPending;
  const runHint = dirty
    ? 'Save the assertions to run them.'
    : !hasEnabledSaved
      ? 'Add and save at least one switched-on assertion.'
      : null;

  return (
    <div className="space-y-4" onKeyDown={stopEnter}>
      <p className="field-hint">
        A test sends the <strong>saved</strong> request and checks the response.
        {requestHasUnsavedChanges ? ' This request has unsaved changes; they are not sent.' : ''}
      </p>

      {generalError && (
        <p role="alert" className="notice notice-danger">
          {generalError}
        </p>
      )}

      {rows.length === 0 && <p className="field-hint">No assertions yet.</p>}
      <ul className="space-y-3">
        {rows.map((row, index) => (
          <AssertionRow
            key={row.key}
            row={row}
            number={index + 1}
            errors={errors}
            index={index}
            onChange={(patch) => update(row.key, patch)}
            onType={(type) =>
              setRows((previous) =>
                previous.map((r) => (r.key === row.key ? withType(r, type) : r)),
              )
            }
            onRemove={() => setRows((previous) => previous.filter((r) => r.key !== row.key))}
          />
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={rows.length >= MAX_ASSERTIONS}
          onClick={() => setRows((previous) => [...previous, newRow()])}
          className="btn btn-secondary btn-sm"
        >
          Add assertion
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty || problemCount > 0 || save.isPending}
          className="btn btn-primary btn-sm"
        >
          {save.isPending ? 'Saving…' : 'Save assertions'}
        </button>
        {dirty && (
          <span role="status" className="text-xs text-warning">
            ● Unsaved assertions
          </span>
        )}
        {problemCount > 0 && (
          <span className="text-sm text-danger">
            Fix {problemCount} {problemCount === 1 ? 'problem' : 'problems'} to save.
          </span>
        )}
        {rows.length >= MAX_ASSERTIONS && (
          <span className="field-hint text-xs">At most {MAX_ASSERTIONS} assertions.</span>
        )}
      </div>

      <section aria-label="Test run" className="space-y-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!canRun}
            onClick={() => run.mutate(environmentId)}
            className="btn btn-primary"
          >
            {run.isPending ? 'Running…' : 'Run tests'}
          </button>
          {runHint && <span className="text-sm text-fg-secondary">{runHint}</span>}
        </div>
        <TestResults run={run.data} error={run.error} saved={saved} />
      </section>
    </div>
  );
}

function AssertionRow({
  row,
  number,
  index,
  errors,
  onChange,
  onType,
  onRemove,
}: {
  row: DraftRow;
  number: number;
  index: number;
  errors: Record<string, string>;
  onChange: (patch: Partial<DraftRow>) => void;
  onType: (type: AssertionType) => void;
  onRemove: () => void;
}) {
  const targetError = errors[`assertions.${index}.target`];
  const expectedError = errors[`assertions.${index}.expected`];
  const hasValue = needsValue(row.type, row.operator);
  const targetLabel = row.type === 'jsonPath' ? 'path' : 'header name';

  return (
    <li className={`rounded-md border border-line p-3 ${row.enabled ? '' : 'opacity-60'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          checked={row.enabled}
          onChange={(e) => onChange({ enabled: e.target.checked })}
          aria-label={`Assertion ${number} is on`}
          className="size-4 accent-brand-600"
        />
        <select
          value={row.type}
          onChange={(e) => onType(e.target.value as AssertionType)}
          aria-label={`Assertion ${number} type`}
          className="input input-sm w-auto"
        >
          {(Object.keys(TYPE_LABELS) as AssertionType[]).map((type) => (
            <option key={type} value={type}>
              {TYPE_LABELS[type]}
            </option>
          ))}
        </select>

        {(row.type === 'jsonPath' || row.type === 'header') && (
          <input
            value={row.target}
            onChange={(e) => onChange({ target: e.target.value })}
            aria-label={`Assertion ${number} ${targetLabel}`}
            maxLength={row.type === 'jsonPath' ? JSON_PATH_MAX : HEADER_NAME_MAX}
            aria-invalid={Boolean(targetError)}
            placeholder={row.type === 'jsonPath' ? '$.data.id' : 'Content-Type'}
            spellCheck={false}
            className="input input-mono input-sm w-48"
          />
        )}

        <select
          value={row.operator}
          onChange={(e) => onChange({ operator: e.target.value as AssertionOperator })}
          aria-label={`Assertion ${number} operator`}
          className="input input-sm w-auto"
        >
          {OPERATORS[row.type].map((operator) => (
            <option key={operator} value={operator}>
              {OPERATOR_LABELS[operator]}
            </option>
          ))}
        </select>

        {hasValue && row.type === 'jsonPath' && (
          <select
            value={row.valueKind}
            onChange={(e) => {
              const valueKind = e.target.value as ValueKind;
              onChange({ valueKind, expected: valueKind === 'boolean' ? 'true' : '' });
            }}
            aria-label={`Assertion ${number} value type`}
            className="input input-sm w-auto"
          >
            <option value="text">text</option>
            <option value="number">number</option>
            <option value="boolean">true / false</option>
            <option value="null">null</option>
          </select>
        )}
        {hasValue &&
          !(row.type === 'jsonPath' && row.valueKind === 'null') &&
          (row.type === 'jsonPath' && row.valueKind === 'boolean' ? (
            <select
              value={row.expected === 'false' ? 'false' : 'true'}
              onChange={(e) => onChange({ expected: e.target.value })}
              aria-label={`Assertion ${number} value`}
              className="input input-sm w-auto"
            >
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          ) : (
            <input
              value={row.expected}
              onChange={(e) => onChange({ expected: e.target.value })}
              aria-label={`Assertion ${number} value`}
              aria-invalid={Boolean(expectedError)}
              maxLength={row.type === 'status' ? 3 : row.type === 'duration' ? 6 : undefined}
              inputMode={
                row.type === 'status' ||
                row.type === 'duration' ||
                (row.type === 'jsonPath' && row.valueKind === 'number')
                  ? 'numeric'
                  : undefined
              }
              spellCheck={false}
              className="input input-mono input-sm w-48 flex-1"
            />
          ))}

        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove assertion ${number}`}
          className="btn btn-secondary btn-sm"
        >
          ✕
        </button>
      </div>
      {targetError && <p className="mt-1 text-xs text-danger">Error: {targetError}</p>}
      {expectedError && <p className="mt-1 text-xs text-danger">Error: {expectedError}</p>}
    </li>
  );
}

function TestResults({
  run,
  error,
  saved,
}: {
  run: TestRun | undefined;
  error: unknown;
  saved: AssertionDto[];
}) {
  if (error) {
    return (
      <p role="alert" className="notice notice-danger">
        {error instanceof ApiError ? error.message : 'Could not reach the server. Try again.'}
      </p>
    );
  }
  if (!run) return <p className="field-hint">Run the tests to see the results here.</p>;

  const { summary, execution, results } = run;
  const byId = new Map(saved.map((a) => [a.id, a]));
  return (
    <div className="space-y-3" aria-label="Test results">
      <p
        role="status"
        className={`notice ${summary.failed + summary.errors > 0 ? 'notice-warning' : 'notice-info'}`}
      >
        {summary.passed} passed, {summary.failed} failed
        {summary.errors > 0 ? `, ${summary.errors} could not be checked` : ''}
        {summary.skipped > 0 ? `, ${summary.skipped} skipped` : ''} (of {summary.total}).
      </p>
      <p className="flex flex-wrap items-center gap-3 text-sm text-fg-secondary">
        {execution.outcome === 'response' && execution.response ? (
          <>
            <StatusBadge
              statusCode={execution.response.statusCode}
              statusText={execution.response.statusText}
            />
            <span>Time: {formatDuration(execution.durationMs)}</span>
          </>
        ) : (
          <span>
            No response was received
            {execution.transportError ? ` (${execution.transportError.code})` : ''}.
          </span>
        )}
      </p>
      <ul className="divide-y divide-line rounded-md border border-line text-sm">
        {results.map((result) => {
          const assertion = byId.get(result.assertionId);
          const style = RESULT_STYLE[result.status];
          return (
            <li
              key={result.assertionId}
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-2"
            >
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${style.className}`}>
                {style.label}
              </span>
              <span className="font-medium">
                {assertion ? describeAssertion(assertion) : 'Assertion'}
              </span>
              {/* Text from the other server can end up in a message: shown as plain text only. */}
              <span className="break-all text-fg-secondary">{result.message}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
