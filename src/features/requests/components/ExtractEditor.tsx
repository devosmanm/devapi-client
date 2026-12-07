import { useScopedId } from '../../../components/id-scope';
import type { ExtractRow } from '../types';
import type { Issues } from '../validation';
import { HEADER_NAME_MAX, JSON_PATH_MAX, VARIABLE_NAME_MAX } from '../../../lib/limits';

type Props = {
  rows: ExtractRow[];
  onChange: (rows: ExtractRow[]) => void;
  issues: Issues;
  /** Whether an environment is selected: the values are saved into it. */
  hasEnvironment: boolean;
};

const MAX_ROWS = 20;

/** A new row: a secret JSON field, because the most common use is a login token. */
const NEW_ROW: ExtractRow = { from: 'jsonPath', path: '$.', variable: '', secret: true };

/**
 * "Save values": after this request is sent, copy a value of the response into a variable of the
 * selected environment, so a later request can use it as {{name}}. Each row names one place in the
 * response (a JSON field or a header) and a variable. Nothing here runs code.
 */
export function ExtractEditor({ rows, onChange, issues, hasEnvironment }: Props) {
  const sid = useScopedId();
  const update = (index: number, row: ExtractRow) =>
    onChange(rows.map((existing, i) => (i === index ? row : existing)));
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index));

  return (
    <div className="space-y-3">
      <p className="field-hint text-sm">
        After this request is sent, copy a value from the response into an environment variable. Use
        it in other requests as <code>{'{{name}}'}</code>, for example a login token in an
        Authorization header.
      </p>
      {!hasEnvironment && rows.length > 0 && (
        <p className="text-sm text-warning">
          Choose an environment above: the values are saved into it.
        </p>
      )}

      {rows.length > 0 && (
        <ul aria-label="Values to save" className="space-y-3">
          {rows.map((row, index) => {
            const path = `config.extract.${index}`;
            const place =
              row.from === 'jsonPath'
                ? issues.errors[`${path}.path`]
                : issues.errors[`${path}.name`];
            const variable = issues.errors[`${path}.variable`];
            const label = (what: string) => `${what}, row ${index + 1}`;
            return (
              <li key={index} className="rounded-md border border-line p-3">
                <div className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,12rem)_auto_auto] sm:items-start">
                  <select
                    aria-label={label('Where to read it')}
                    value={row.from}
                    onChange={(e) =>
                      update(
                        index,
                        e.target.value === 'header'
                          ? { from: 'header', name: '', variable: row.variable, secret: row.secret }
                          : {
                              from: 'jsonPath',
                              path: '$.',
                              variable: row.variable,
                              secret: row.secret,
                            },
                      )
                    }
                    className="input input-sm"
                  >
                    <option value="jsonPath">JSON field</option>
                    <option value="header">Header</option>
                  </select>
                  <div>
                    <input
                      aria-label={label(row.from === 'jsonPath' ? 'JSON path' : 'Header name')}
                      maxLength={row.from === 'jsonPath' ? JSON_PATH_MAX : HEADER_NAME_MAX}
                      aria-invalid={Boolean(place)}
                      value={row.from === 'jsonPath' ? row.path : row.name}
                      onChange={(e) =>
                        update(
                          index,
                          row.from === 'jsonPath'
                            ? { ...row, path: e.target.value }
                            : { ...row, name: e.target.value },
                        )
                      }
                      placeholder={row.from === 'jsonPath' ? '$.data.token' : 'X-Session-Id'}
                      spellCheck={false}
                      className="input input-sm input-mono"
                    />
                    {place && <p className="mt-1 text-sm text-danger">{place}</p>}
                  </div>
                  <div>
                    <input
                      aria-label={label('Variable name')}
                      maxLength={VARIABLE_NAME_MAX}
                      aria-invalid={Boolean(variable)}
                      value={row.variable}
                      onChange={(e) => update(index, { ...row, variable: e.target.value })}
                      placeholder="token"
                      spellCheck={false}
                      className="input input-sm input-mono"
                    />
                    {variable && <p className="mt-1 text-sm text-danger">{variable}</p>}
                  </div>
                  <label
                    htmlFor={sid(`secret-${index}`)}
                    className="flex h-7 items-center gap-1.5 whitespace-nowrap text-sm"
                  >
                    <input
                      id={sid(`secret-${index}`)}
                      type="checkbox"
                      checked={row.secret}
                      onChange={(e) => update(index, { ...row, secret: e.target.checked })}
                      className="size-4 accent-brand-600"
                    />
                    Secret
                  </label>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={label('Remove')}
                    className="btn btn-ghost btn-sm"
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={rows.length >= MAX_ROWS}
          onClick={() => onChange([...rows, NEW_ROW])}
          className="btn btn-secondary btn-sm"
        >
          Add a value to save
        </button>
        {rows.length >= MAX_ROWS && (
          <span className="field-hint text-xs">At most {MAX_ROWS} rows.</span>
        )}
      </div>
      <p className="field-hint text-xs">
        A secret is stored encrypted and shown masked, like other secret variables. A path looks
        like <code>$.data.token</code> or <code>$.items[0].id</code>: it names one value, with no
        wildcards or filters.
      </p>
    </div>
  );
}
