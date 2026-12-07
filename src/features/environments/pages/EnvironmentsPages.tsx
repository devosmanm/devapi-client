import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '../../../components/EmptyState';
import { LoadError } from '../../../components/LoadError';
import { ModalDialog } from '../../../components/ModalDialog';
import { LoadingState } from '../../../components/Skeleton';
import { ApiError } from '../../../lib/api-client';
import { VariableEditor } from '../components/VariableEditor';
import { useEnvironment, useEnvironmentActions, useEnvironments } from '../hooks/useEnvironments';
import type { Environment, Variable } from '../types';
import { validateVariables } from '../validation';
import { HelpTip } from '../../help';

const Main = ({ children }: { children: React.ReactNode }) => (
  <main className="flex-1 space-y-4 p-6 lg:p-8">{children}</main>
);

/** The list of environments, with a form to add one. */
export function EnvironmentsPage() {
  const list = useEnvironments();
  const { create } = useEnvironmentActions();
  const navigate = useNavigate();
  const [name, setName] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === '') return;
    create.mutate(trimmed, {
      onSuccess: (created) => void navigate(`/environments/${created.id}`),
    });
  }

  const createError =
    create.error instanceof ApiError
      ? create.error.message
      : create.error
        ? 'Could not create it.'
        : null;

  return (
    <Main>
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold">Environments</h1>
        <HelpTip topic="environments" />
      </div>
      <p className="field-hint">
        An environment is a set of variables, such as Local or Staging. Use{' '}
        <code>{'{{name}}'}</code> in a URL, header, parameter or body, then pick the environment
        next to the URL to fill them in. Mark credentials as <strong>secret</strong>: they are
        stored encrypted and never shown again.
      </p>

      <form onSubmit={submit} className="card flex flex-wrap items-end gap-3 p-4" noValidate>
        <div>
          <label htmlFor="env-name" className="field-label">
            New environment name
          </label>
          <input
            id="env-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            className="input mt-1"
            placeholder="Local"
          />
        </div>
        <button
          type="submit"
          disabled={create.isPending || name.trim() === ''}
          className="btn btn-primary"
        >
          {create.isPending ? 'Creating…' : 'Create environment'}
        </button>
        {createError && (
          <p role="alert" className="text-sm text-danger">
            {createError}
          </p>
        )}
      </form>

      {list.isPending ? (
        <LoadingState label="Loading environments…" rows={2} />
      ) : list.error ? (
        <LoadError
          error={list.error}
          what="your environments"
          onRetry={() => void list.refetch()}
        />
      ) : list.data.length === 0 ? (
        <EmptyState title="No environments">No environments yet. Create one above.</EmptyState>
      ) : (
        <ul className="card divide-y divide-line">
          {list.data.map((environment) => (
            <li
              key={environment.id}
              className="flex items-center justify-between gap-3 p-3 text-sm"
            >
              <Link to={`/environments/${environment.id}`} className="link font-medium">
                {environment.name}
              </Link>
              <span className="text-fg-secondary">
                {environment.variableCount}{' '}
                {environment.variableCount === 1 ? 'variable' : 'variables'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Main>
  );
}

/** Open one environment from the URL. */
export function EnvironmentEditorPage() {
  const { environmentId } = useParams();
  const { data, isPending, error, refetch } = useEnvironment(environmentId);

  if (isPending) {
    return (
      <Main>
        <LoadingState label="Loading environment…" rows={2} />
      </Main>
    );
  }
  if (error) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <Main>
        <div role="alert" className="notice notice-danger">
          <p>
            {missing ? 'This environment no longer exists.' : 'Could not load this environment.'}
          </p>
          {missing ? (
            <Link to="/environments" className="link mt-2 inline-block font-medium">
              Back to environments
            </Link>
          ) : (
            <button type="button" className="link mt-2 font-medium" onClick={() => void refetch()}>
              Retry
            </button>
          )}
        </div>
      </Main>
    );
  }
  // Remounting on every saved version resets the form to what the server now holds.
  return <EnvironmentForm key={`${data.id}:${data.updatedAt}`} environment={data} />;
}

const toVariables = (environment: Environment): Variable[] =>
  environment.variables.map(({ id, key, value, isSecret }) => ({ id, key, value, isSecret }));

function EnvironmentForm({ environment }: { environment: Environment }) {
  const navigate = useNavigate();
  const { update, remove } = useEnvironmentActions();
  const initialVariables = useMemo(() => toVariables(environment), [environment]);
  const [name, setName] = useState(environment.name);
  const [variables, setVariables] = useState<Variable[]>(initialVariables);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const leaveGuard = useRef({ allow: false });
  // Server messages apply only to what was sent; they clear when the user edits again.
  const [submitted, setSubmitted] = useState<string | null>(null);

  const snapshot = JSON.stringify({ name, variables });
  const dirty =
    snapshot !== JSON.stringify({ name: environment.name, variables: initialVariables });

  const clientErrors = validateVariables(variables);
  const serverErrors: Record<string, string> =
    update.error instanceof ApiError && submitted === snapshot
      ? Object.fromEntries((update.error.details ?? []).map((d) => [d.field, d.message]))
      : {};
  const errors = { ...serverErrors, ...clientErrors };
  const nameError = name.trim() === '' ? 'Name is required.' : (serverErrors['name'] ?? null);
  const problems = Object.keys(clientErrors).length + (nameError && name.trim() === '' ? 1 : 0);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !leaveGuard.current.allow && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function save(event: FormEvent) {
    event.preventDefault();
    if (problems > 0 || !dirty) return;
    setSubmitted(snapshot);
    update.mutate({
      id: environment.id,
      changes: {
        ...(name.trim() !== environment.name ? { name: name.trim() } : {}),
        variables,
      },
    });
  }

  const generalError =
    update.error instanceof ApiError
      ? update.error.details?.length
        ? null
        : update.error.message
      : update.error
        ? 'Could not reach the server. Your changes are still here; try again.'
        : null;

  return (
    <Main>
      <p className="text-sm">
        <Link to="/environments" className="link">
          ← All environments
        </Link>
      </p>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">Environment</h1>
        {dirty && (
          <span
            role="status"
            className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning"
          >
            ● Unsaved changes
          </span>
        )}
      </div>

      {blocker.state === 'blocked' && (
        <ModalDialog label="Unsaved changes" onDismiss={() => blocker.reset()}>
          <p className="font-medium">You have unsaved changes. Leave without saving?</p>
          <p className="mt-1 text-sm text-fg-secondary">
            Leaving discards your edits. Keep editing to save them first.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => blocker.proceed()} className="btn btn-secondary">
              Leave without saving
            </button>
            <button
              type="button"
              data-autofocus
              onClick={() => blocker.reset()}
              className="btn btn-primary"
            >
              Keep editing
            </button>
          </div>
        </ModalDialog>
      )}

      {generalError && (
        <p role="alert" className="notice notice-danger">
          {generalError}
        </p>
      )}

      <form onSubmit={save} className="space-y-4" noValidate>
        <div>
          <label htmlFor="env-title" className="field-label">
            Name
          </label>
          <input
            id="env-title"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            aria-invalid={Boolean(nameError)}
            className="input mt-1"
          />
          {nameError && <p className="mt-1 text-sm text-danger">{nameError}</p>}
        </div>

        <section className="card p-4" aria-label="Variables">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-base font-semibold">Variables</h2>
            <HelpTip topic="environments" />
          </div>
          <VariableEditor variables={variables} onChange={setVariables} errors={errors} />
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={!dirty || problems > 0 || update.isPending}
            className="btn btn-primary"
          >
            {update.isPending ? 'Saving…' : 'Save'}
          </button>
          {problems > 0 && (
            <span className="text-sm text-danger">
              Fix {problems} {problems === 1 ? 'problem' : 'problems'} to save.
            </span>
          )}
          {confirmingDelete ? (
            <span
              role="group"
              aria-label="Confirm deleting this environment"
              className="flex items-center gap-2 text-sm"
            >
              Delete this environment and its variables?
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(environment.id, {
                    onSuccess: () => {
                      leaveGuard.current.allow = true;
                      void navigate('/environments', { replace: true });
                    },
                  })
                }
                className="btn btn-danger btn-sm"
              >
                Confirm delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="btn btn-danger-outline"
            >
              Delete
            </button>
          )}
        </div>
        {remove.error && (
          <p role="alert" className="notice notice-danger">
            Could not delete the environment. Try again.
          </p>
        )}
      </form>
    </Main>
  );
}
