import { useState } from 'react';
import { useScopedId } from '../../../components/id-scope';
import {
  blankAuth,
  hasAuthorizationHeader,
  isStoredCredential,
  sendsCredentialsInClear,
} from '../auth-helper';
import { SECRET_MASK, type AuthField, type KeyValueRow, type RequestAuth } from '../types';
import type { Issues } from '../validation';
import { KEY_MAX, VALUE_MAX } from '../../../lib/limits';

type Props = {
  auth: RequestAuth | undefined;
  headers: KeyValueRow[];
  urlTemplate: string;
  issues: Issues;
  /** The new setting, or undefined for "none". */
  onChange: (auth: RequestAuth | undefined) => void;
  /** Lets the note about an existing Authorization header lead the user to Headers. */
  onShowTab: (tab: 'headers') => void;
};

const TYPES: { value: RequestAuth['type']; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'bearer', label: 'Bearer token' },
  { value: 'basic', label: 'Basic' },
  { value: 'apiKey', label: 'API key' },
];

/**
 * The authentication helper: one structured setting on the request. Credentials typed here are
 * stored encrypted by the server and come back only as "Stored securely": they can be replaced
 * or removed but never read. A {{variable}} keeps a credential out of the request altogether and
 * is suggested everywhere.
 */
export function AuthEditor({ auth, headers, urlTemplate, issues, onChange, onShowTab }: Props) {
  const sid = useScopedId();
  const type = auth?.type ?? 'none';
  const authorizationInHeaders = !auth && hasAuthorizationHeader(headers);
  const problem = issues.errors['config.auth'];

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="field-label">Authentication type</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {TYPES.map((option) => (
            <label
              key={option.value}
              className="flex items-center gap-1.5 text-sm text-neutral-800"
            >
              <input
                type="radio"
                name={sid('auth-type')}
                value={option.value}
                checked={type === option.value}
                onChange={() => onChange(blankAuth(option.value))}
                className="size-4 accent-brand-600"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {authorizationInHeaders && (
        <div role="status" className="notice notice-info text-sm">
          <p>
            This request sets an Authorization header in Headers. Choose a type here only after
            removing that header, because the server refuses both together.
          </p>
          <button
            type="button"
            className="link mt-1 font-medium"
            onClick={() => onShowTab('headers')}
          >
            Show Headers
          </button>
        </div>
      )}

      {auth && auth.type !== 'none' && sendsCredentialsInClear(urlTemplate) && (
        <p role="alert" className="notice notice-warning text-sm">
          This request goes to an <code>http://</code> address. The server only sends these
          credentials over <code>https://</code> (a local address is the exception), so sending will
          be refused. Change the address to <code>https://</code>.
        </p>
      )}

      {problem && (
        <p role="alert" className="notice notice-danger text-sm">
          {problem}
        </p>
      )}

      {type === 'none' && (
        <p className="field-hint">
          Choose a type to add credentials. Nothing is sent until you do.
        </p>
      )}

      {auth?.type === 'bearer' && (
        <CredentialField
          label="Token"
          field={auth.token}
          problem={
            issues.errors['config.auth.token.value'] ?? issues.warnings['config.auth.token.value']
          }
          onChange={(token) => onChange({ type: 'bearer', token })}
          help={'Sent as "Authorization: Bearer <token>".'}
        />
      )}

      {auth?.type === 'basic' && (
        <div className="space-y-4">
          <div>
            <label htmlFor={sid('auth-username')} className="field-label">
              Username
            </label>
            <input
              id={sid('auth-username')}
              maxLength={KEY_MAX}
              value={auth.username}
              onChange={(e) => onChange({ ...auth, username: e.target.value })}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(issues.errors['config.auth.username'])}
              className="input input-mono mt-1"
            />
            <Message
              error={issues.errors['config.auth.username']}
              warning={issues.warnings['config.auth.username']}
            />
          </div>
          <CredentialField
            label="Password"
            field={auth.password}
            problem={
              issues.errors['config.auth.password.value'] ??
              issues.warnings['config.auth.password.value']
            }
            onChange={(password) => onChange({ ...auth, password })}
            help={'Sent as "Authorization: Basic" with the username and password encoded together.'}
          />
        </div>
      )}

      {auth?.type === 'apiKey' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4">
            <div>
              <label htmlFor={sid('auth-key-in')} className="field-label">
                Add to
              </label>
              <select
                id={sid('auth-key-in')}
                value={auth.in}
                onChange={(e) => onChange({ ...auth, in: e.target.value as 'header' | 'query' })}
                className="input mt-1 w-auto"
              >
                <option value="header">Header</option>
                <option value="query">Query parameter</option>
              </select>
            </div>
            <div className="min-w-48 flex-1">
              <label htmlFor={sid('auth-key-name')} className="field-label">
                Key name
              </label>
              <input
                id={sid('auth-key-name')}
                maxLength={KEY_MAX}
                value={auth.name}
                onChange={(e) => onChange({ ...auth, name: e.target.value })}
                placeholder={auth.in === 'header' ? 'X-API-Key' : 'api_key'}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={Boolean(issues.errors['config.auth.name'])}
                className="input input-mono mt-1"
              />
              <Message error={issues.errors['config.auth.name']} />
            </div>
          </div>
          <CredentialField
            label="Key"
            field={auth.value}
            problem={
              issues.errors['config.auth.value.value'] ?? issues.warnings['config.auth.value.value']
            }
            onChange={(value) => onChange({ ...auth, value })}
            help={
              auth.in === 'header'
                ? 'Sent in the header named above.'
                : 'Added to the query string when the request is sent. It is not kept in the history.'
            }
          />
        </div>
      )}
    </div>
  );
}

function Message({ error, warning }: { error?: string | undefined; warning?: string | undefined }) {
  if (error) return <p className="mt-1 text-sm text-danger">Error: {error}</p>;
  if (warning) return <p className="mt-1 text-sm text-warning">Warning: {warning}</p>;
  return null;
}

/** One credential: hidden while typed, and only ever "Stored securely" once the server holds it. */
function CredentialField({
  label,
  field,
  problem,
  help,
  onChange,
}: {
  label: string;
  field: AuthField;
  problem?: string | undefined;
  help: string;
  onChange: (field: AuthField) => void;
}) {
  const sid = useScopedId();
  const [shown, setShown] = useState(false);
  const stored = isStoredCredential(field);
  const id = sid(`auth-${label.toLowerCase()}`);

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {stored ? (
        <div className="mt-1 flex items-center gap-2">
          <input
            id={id}
            type="password"
            readOnly
            value={SECRET_MASK}
            aria-label={`${label} (stored securely)`}
            className="input input-mono flex-1"
          />
          <span className="field-hint shrink-0 text-xs">Stored securely</span>
          <button
            type="button"
            // Starting over: the new value carries no id, so the old secret is discarded on save.
            onClick={() => onChange({ value: '' })}
            aria-label={`Replace ${label.toLowerCase()}`}
            className="btn btn-secondary btn-sm"
          >
            Replace
          </button>
        </div>
      ) : (
        <div className="mt-1 flex items-center gap-3">
          <input
            id={id}
            type={shown ? 'text' : 'password'}
            value={field.value}
            onChange={(e) => onChange({ value: e.target.value })}
            placeholder="{{variable}} or the value"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(problem) && (!field.value || field.value.length > VALUE_MAX)}
            className="input input-mono flex-1"
          />
          <label className="flex shrink-0 items-center gap-1 text-xs text-fg-secondary">
            <input
              type="checkbox"
              checked={shown}
              onChange={(e) => setShown(e.target.checked)}
              aria-label={`Show ${label.toLowerCase()}`}
              className="size-4 accent-brand-600"
            />
            Show
          </label>
        </div>
      )}
      <p className="field-hint mt-1 text-xs">
        {help} Use a <code>{'{{variable}}'}</code> to keep it out of this request.
      </p>
      {problem && <Message warning={problem} />}
    </div>
  );
}
