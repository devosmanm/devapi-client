import { useRef } from 'react';
import { useScopedId } from '../../../components/id-scope';
import { MAX_ROWS } from '../limits';
import type { Issues } from '../validation';
import { SECRET_MASK, type KeyValueRow } from '../types';
import { KEY_MAX } from '../../../lib/limits';

type Props = {
  /** Plural name used in labels, for example "Header". */
  label: string;
  /** Path prefix that matches validation and server error keys, for example "config.headers". */
  basePath: string;
  rows: KeyValueRow[];
  onChange: (rows: KeyValueRow[]) => void;
  /** Problems from the form (client checks) and the server, keyed by path. */
  issues: Issues;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  /** One line shown while the list is empty, saying what these rows are for. */
  emptyHint?: string;
};

/** The row with its stored credential let go: the user is about to type a new value. */
function replaced(row: KeyValueRow): KeyValueRow {
  return { key: row.key, value: '', enabled: row.enabled };
}

/** A row showing a stored credential: its real text is never in the browser. */
const isStored = (row: KeyValueRow) => row.value === SECRET_MASK || row.secretId !== undefined;

/** A copy of the row right after it. A copy never carries a stored credential's id. */
function duplicateRow(rows: KeyValueRow[], index: number): KeyValueRow[] {
  const row = rows[index];
  if (!row || isStored(row)) return rows;
  return [
    ...rows.slice(0, index + 1),
    { key: row.key, value: row.value, enabled: row.enabled },
    ...rows.slice(index + 1),
  ];
}

const BLANK_ROW: KeyValueRow = { key: '', value: '', enabled: true };

/** Editable rows with an enable checkbox, so a value can be switched off without losing it. */
export function KeyValueEditor({
  label,
  basePath,
  rows,
  onChange,
  issues,
  keyPlaceholder = 'Name',
  valuePlaceholder = 'Value',
  emptyHint,
}: Props) {
  const sid = useScopedId();
  // With no rows yet, one empty row is shown so there is always a field to type in. It exists on
  // screen only: nothing empty is saved or counted as an unsaved change until the user types.
  const empty = rows.length === 0;
  const firstName = useRef<HTMLInputElement>(null);
  const shown = empty ? [BLANK_ROW] : rows;
  const update = (index: number, patch: Partial<KeyValueRow>) =>
    onChange(
      empty
        ? [{ ...BLANK_ROW, ...patch }]
        : rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );

  return (
    // In a narrow area each row becomes a small block: name and actions, then the value.
    <div className="@container">
      {empty && emptyHint && <p className="field-hint mb-3 text-xs">{emptyHint}</p>}
      {shown.length > 0 && (
        // Visual column titles only: every field below already has its own accessible name.
        <div
          aria-hidden
          className="mb-1.5 hidden items-center gap-2 px-1 text-xs font-medium uppercase tracking-wide text-fg-muted @min-[440px]:flex"
        >
          <span className="w-4 shrink-0 text-center">Use</span>
          <span className="w-1/3 px-1">Name</span>
          <span className="flex-1 px-1">Value</span>
          <span className="w-[4.75rem] shrink-0" />
        </div>
      )}

      <ul className="space-y-2">
        {shown.map((row, index) => {
          const keyPath = `${basePath}.${index}.key`;
          const valuePath = `${basePath}.${index}.value`;
          const messages = [
            issues.errors[keyPath] && { kind: 'Error', text: issues.errors[keyPath] },
            issues.errors[valuePath] && { kind: 'Error', text: issues.errors[valuePath] },
            issues.warnings[keyPath] && { kind: 'Warning', text: issues.warnings[keyPath] },
          ].filter((message): message is { kind: string; text: string } => Boolean(message));
          const hasError = Boolean(issues.errors[keyPath] || issues.errors[valuePath]);
          const messageId = sid(`${basePath}-${index}-message`);
          const describedBy = messages.length > 0 ? messageId : undefined;

          return (
            <li key={index}>
              <div
                className={`flex flex-wrap items-center gap-2 rounded-md border border-line p-2 transition-colors @min-[440px]:flex-nowrap @min-[440px]:border-0 @min-[440px]:px-1 @min-[440px]:py-0.5 ${
                  row.enabled ? '' : 'bg-surface-muted/70'
                }`}
              >
                <input
                  type="checkbox"
                  checked={row.enabled}
                  onChange={(e) => update(index, { enabled: e.target.checked })}
                  aria-label={`Enable ${label.toLowerCase()} ${index + 1}`}
                  title={row.enabled ? 'Sent with the request' : 'Switched off: not sent'}
                  className="size-4 shrink-0 accent-brand-600"
                />
                {/* A switched-off row is muted and struck through, and still fully editable. */}
                <input
                  value={row.key}
                  maxLength={KEY_MAX}
                  onChange={(e) => update(index, { key: e.target.value })}
                  ref={index === 0 ? firstName : undefined}
                  placeholder={keyPlaceholder}
                  aria-label={`${label} name ${index + 1}`}
                  aria-invalid={hasError}
                  aria-describedby={describedBy}
                  spellCheck={false}
                  className={`input input-mono input-sm min-w-0 flex-1 @min-[440px]:w-1/3 @min-[440px]:flex-none ${
                    row.enabled ? '' : 'text-fg-muted line-through'
                  }`}
                />
                <div className="order-last flex w-full min-w-0 items-center gap-2 @min-[440px]:order-none @min-[440px]:w-auto @min-[440px]:flex-1">
                  {row.value === SECRET_MASK ? (
                    // A stored credential: the browser never has the real text. It is kept as it is
                    // (mask and secretId go back to the server unchanged) unless the user replaces it.
                    <>
                      <input
                        type="password"
                        readOnly
                        value={SECRET_MASK}
                        aria-label={`${label} value ${index + 1} (stored securely)`}
                        className="input input-mono input-sm min-w-0 flex-1"
                      />
                      <span className="field-hint shrink-0 text-xs">Stored securely</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange(rows.map((r, i) => (i === index ? replaced(r) : r)))
                        }
                        aria-label={`Replace ${label.toLowerCase()} value ${index + 1}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Replace
                      </button>
                    </>
                  ) : (
                    <input
                      value={row.value}
                      onChange={(e) => update(index, { value: e.target.value })}
                      placeholder={valuePlaceholder}
                      aria-label={`${label} value ${index + 1}`}
                      aria-invalid={hasError}
                      aria-describedby={describedBy}
                      spellCheck={false}
                      className={`input input-mono input-sm min-w-0 flex-1 ${
                        row.enabled ? '' : 'text-fg-muted line-through'
                      }`}
                    />
                  )}
                </div>
                <span className="flex w-[4.75rem] shrink-0 justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => onChange(duplicateRow(rows, index))}
                    disabled={empty || rows.length >= MAX_ROWS || isStored(row)}
                    aria-label={`Duplicate ${label.toLowerCase()} ${index + 1}`}
                    title={
                      isStored(row)
                        ? 'A stored secret cannot be duplicated. Replace it first.'
                        : 'Duplicate this row'
                    }
                    className="btn btn-ghost btn-sm px-2 hover:bg-brand-50 hover:text-brand-700"
                  >
                    <span aria-hidden>⧉</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(rows.filter((_, i) => i !== index))}
                    disabled={empty}
                    aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                    title="Remove this row"
                    className="btn btn-ghost btn-sm px-2 hover:bg-danger-soft hover:text-danger"
                  >
                    <span aria-hidden>✕</span>
                  </button>
                </span>
              </div>
              <div id={messageId}>
                {messages.map((message) => (
                  <p
                    key={message.text}
                    className={`ml-6 mt-1 text-xs ${message.kind === 'Error' ? 'text-danger' : 'text-warning'}`}
                  >
                    {message.kind}: {message.text}
                  </p>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        // The empty row is already there: take the user to it instead of adding a second blank one.
        onClick={() => (empty ? firstName.current?.focus() : onChange([...rows, BLANK_ROW]))}
        disabled={rows.length >= MAX_ROWS}
        className="btn btn-secondary btn-sm mt-3"
      >
        Add {label.toLowerCase()}
      </button>
      {rows.length >= MAX_ROWS && (
        <p className="field-hint mt-1 text-xs">At most {MAX_ROWS} rows.</p>
      )}
    </div>
  );
}
