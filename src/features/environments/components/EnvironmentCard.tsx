import type { ActiveEnvironment } from '../hooks/useEnvironments';

/**
 * A side panel for the request being edited: which {{variables}} it uses and whether the selected
 * environment defines each one. It does not repeat what the request bar already shows (the
 * environment's name, the selector, the "Manage" link) and it is not shown at all when the request
 * uses no variables. Secret values are never available here (the server only sends a mask); a
 * secret is marked with a lock and the word "Secret".
 */
export function EnvironmentCard({
  active,
  usedNames,
}: {
  active: ActiveEnvironment;
  /** The {{names}} the request uses. */
  usedNames: string[];
}) {
  if (usedNames.length === 0) return null;

  const environment = active.current;
  const variables = new Map(environment?.variables.map((variable) => [variable.key, variable]));
  const loading = active.id !== null && !environment;
  const defined = usedNames.filter((name) => variables.has(name)).length;

  return (
    <aside aria-label="Request variables" className="card space-y-3 p-4 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Variables in this request</h2>
        {environment && (
          <span className="text-xs text-fg-muted">
            {defined} of {usedNames.length} defined
          </span>
        )}
      </div>

      {loading && (
        <p role="status" className="text-xs text-fg-secondary">
          Loading environment…
        </p>
      )}

      <ul className="space-y-1.5">
        {usedNames.map((name) => {
          const variable = variables.get(name);
          return (
            <li
              key={name}
              className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs"
            >
              <code className="break-all">{`{{${name}}}`}</code>
              {environment ? (
                variable ? (
                  <span className="text-success">
                    <span aria-hidden>✓ </span>Defined
                    {variable.isSecret && (
                      <span className="ml-1.5 text-fg-secondary">
                        <span aria-hidden>🔒 </span>Secret
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-warning">
                    <span aria-hidden>⚠ </span>Not defined
                  </span>
                )
              ) : (
                !loading && <span className="text-fg-muted">Unresolved</span>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
