import { useRef } from 'react';
import { SECRET_MASK } from '../../../lib/secret-mask';
import { MAX_VARIABLES, type Variable } from '../types';
import { VARIABLE_NAME_MAX } from '../../../lib/limits';

type Props = {
  variables: Variable[];
  onChange: (variables: Variable[]) => void;
  /** Problems from the form and the server, keyed by path (for example "variables.0.key"). */
  errors: Record<string, string>;
};

/** A variable the server already holds as a secret, which the browser only has as the mask. */
const isStoredSecret = (variable: Variable) => variable.isSecret && variable.value === SECRET_MASK;

const BLANK_VARIABLE: Variable = { key: '', value: '', isSecret: false };

/**
 * Editable variables. A secret is typed into a hidden field and, once saved, is shown only as
 * "Stored securely": it cannot be read back, only replaced or removed.
 */
export function VariableEditor({ variables, onChange, errors }: Props) {
  // With no variables yet, one empty row is shown so there is always a field to type in. It exists
  // on screen only: nothing empty is saved or counted as a change until the user types.
  const empty = variables.length === 0;
  const firstName = useRef<HTMLInputElement>(null);
  const shown = empty ? [BLANK_VARIABLE] : variables;
  const update = (index: number, patch: Partial<Variable>) =>
    onChange(
      empty
        ? [{ ...BLANK_VARIABLE, ...patch }]
        : variables.map((variable, i) => (i === index ? { ...variable, ...patch } : variable)),
    );

  return (
    // In a narrow area each variable becomes a small block: name and options, then the value.
    <div className="@container">
      <ul className="space-y-2">
        {shown.map((variable, index) => {
          const keyError = errors[`variables.${index}.key`];
          const valueError = errors[`variables.${index}.value`];
          const stored = isStoredSecret(variable);
          const number = index + 1;

          return (
            <li key={variable.id ?? `new-${index}`}>
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-line p-2 @min-[480px]:flex-nowrap @min-[480px]:border-0 @min-[480px]:p-0">
                <input
                  value={variable.key}
                  onChange={(e) => update(index, { key: e.target.value })}
                  ref={index === 0 ? firstName : undefined}
                  placeholder="Name"
                  aria-label={`Variable name ${number}`}
                  maxLength={VARIABLE_NAME_MAX}
                  aria-invalid={Boolean(keyError)}
                  spellCheck={false}
                  className="input input-mono input-sm min-w-0 flex-1 @min-[480px]:w-1/3 @min-[480px]:flex-none"
                />
                <div className="order-last flex w-full min-w-0 items-center gap-2 @min-[480px]:order-none @min-[480px]:w-auto @min-[480px]:flex-1">
                  {stored ? (
                    <>
                      <input
                        type="password"
                        readOnly
                        value={SECRET_MASK}
                        aria-label={`Variable value ${number} (stored securely)`}
                        className="input input-mono input-sm min-w-0 flex-1"
                      />
                      <span className="field-hint shrink-0 text-xs">Stored securely</span>
                      <button
                        type="button"
                        onClick={() => update(index, { value: '' })}
                        aria-label={`Replace variable value ${number}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Replace
                      </button>
                    </>
                  ) : (
                    <input
                      type={variable.isSecret ? 'password' : 'text'}
                      value={variable.value}
                      onChange={(e) => update(index, { value: e.target.value })}
                      placeholder={variable.isSecret ? 'Secret value' : 'Value'}
                      aria-label={`Variable value ${number}`}
                      aria-invalid={Boolean(valueError)}
                      autoComplete="off"
                      spellCheck={false}
                      className="input input-mono input-sm min-w-0 flex-1"
                    />
                  )}
                </div>
                <label className="flex shrink-0 items-center gap-1 text-xs text-fg-secondary">
                  <input
                    type="checkbox"
                    checked={variable.isSecret}
                    // A stored secret cannot be turned into a visible value: that would reveal it.
                    disabled={stored}
                    onChange={(e) => update(index, { isSecret: e.target.checked })}
                    aria-label={`Variable ${number} is secret`}
                    className="size-4 accent-brand-600"
                  />
                  Secret
                </label>
                <button
                  type="button"
                  onClick={() => onChange(variables.filter((_, i) => i !== index))}
                  disabled={empty}
                  aria-label={`Remove variable ${number}`}
                  className="btn btn-secondary btn-sm"
                >
                  ✕
                </button>
              </div>
              {keyError && <p className="mt-1 text-xs text-danger">Error: {keyError}</p>}
              {valueError && <p className="mt-1 text-xs text-danger">Error: {valueError}</p>}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() =>
          // The empty row is already there: take the user to it instead of adding a second blank one.
          empty ? firstName.current?.focus() : onChange([...variables, BLANK_VARIABLE])
        }
        disabled={variables.length >= MAX_VARIABLES}
        className="btn btn-secondary btn-sm mt-3"
      >
        Add variable
      </button>
      {errors['variables'] && <p className="mt-1 text-sm text-danger">{errors['variables']}</p>}
    </div>
  );
}
