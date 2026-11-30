import { useScopedId } from '../../../components/id-scope';
import type { Issues } from '../validation';
import { jsonProblem } from '../validation';
import type { RequestBody } from '../types';
import { KeyValueEditor } from './KeyValueEditor';

type Props = {
  body: RequestBody;
  onChange: (body: RequestBody) => void;
  issues: Issues;
};

const TYPES = [
  { value: 'none', label: 'None' },
  { value: 'json', label: 'JSON' },
  { value: 'text', label: 'Text' },
  { value: 'form', label: 'Form (URL-encoded)' },
] as const;

const CONTENT_TYPES: Record<RequestBody['type'], string | null> = {
  none: null,
  json: 'application/json',
  text: 'text/plain',
  form: 'application/x-www-form-urlencoded',
};

/** Switching between JSON and Text keeps what was typed; switching elsewhere starts clean. */
function switchType(body: RequestBody, type: RequestBody['type']): RequestBody {
  if (type === body.type) return body;
  const text = body.type === 'json' || body.type === 'text' ? body.content : '';
  if (type === 'json' || type === 'text') return { type, content: text };
  if (type === 'form') return { type: 'form', fields: [] };
  return { type: 'none' };
}

export function BodyEditor({ body, onChange, issues }: Props) {
  const sid = useScopedId();
  const contentPath = 'config.body.content';
  const warning = issues.warnings[contentPath];
  const error = issues.errors[contentPath];
  const jsonValid =
    body.type === 'json' && body.content.trim() !== '' && !jsonProblem(body.content);

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="field-label">Body type</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {TYPES.map((option) => (
            <label
              key={option.value}
              className="flex items-center gap-1.5 text-sm text-neutral-800"
            >
              <input
                type="radio"
                name="body-type"
                className="size-4 accent-brand-600"
                value={option.value}
                checked={body.type === option.value}
                onChange={() => onChange(switchType(body, option.value))}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {CONTENT_TYPES[body.type] && (
        <p className="field-hint text-xs">
          Default content type: <code>{CONTENT_TYPES[body.type]}</code>
        </p>
      )}

      {body.type === 'none' && <p className="field-hint">This request has no body.</p>}

      {(body.type === 'json' || body.type === 'text') && (
        <div>
          <label htmlFor={sid('body-content')} className="field-label">
            Body content
          </label>
          <textarea
            id={sid('body-content')}
            value={body.content}
            onChange={(e) => onChange({ type: body.type, content: e.target.value })}
            rows={12}
            spellCheck={false}
            aria-invalid={Boolean(error)}
            className="input input-mono mt-1"
          />
          <div className="mt-2 flex items-center gap-3">
            {body.type === 'json' && (
              <button
                type="button"
                disabled={!jsonValid}
                onClick={() =>
                  // Formatting only ever changes whitespace, and only when the text is valid JSON.
                  onChange({
                    type: 'json',
                    content: JSON.stringify(JSON.parse(body.content), null, 2),
                  })
                }
                className="btn btn-secondary btn-sm"
              >
                Format JSON
              </button>
            )}
            {jsonValid && (
              <span className="inline-flex items-center gap-1 text-sm text-success">
                <span aria-hidden>✓</span>
                <span>Valid JSON</span>
              </span>
            )}
            {warning && <span className="text-sm text-warning">Warning: {warning}</span>}
            {error && <span className="text-sm text-danger">Error: {error}</span>}
          </div>
        </div>
      )}

      {body.type === 'form' && (
        <KeyValueEditor
          label="Field"
          basePath="config.body.fields"
          rows={body.fields}
          onChange={(fields) => onChange({ type: 'form', fields })}
          issues={issues}
        />
      )}
    </div>
  );
}
