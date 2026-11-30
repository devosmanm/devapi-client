import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../components/EmptyState';
import { LoadError } from '../../../components/LoadError';
import { LoadingState } from '../../../components/Skeleton';
import { formatBytes, formatDuration } from '../../../lib/format';
import { Outcome } from '../components/Outcome';
import { useHistory, useHistoryActions } from '../hooks/useHistory';
import { MethodBadge } from '../../../components/MethodBadge';

type ResultFilter = 'all' | 'response' | 'transport_error';

export function HistoryPage() {
  const history = useHistory();
  const { remove, clear } = useHistoryActions();
  const [confirmingClear, setConfirmingClear] = useState(false);

  const entries = history.data?.pages.flatMap((page) => page.items) ?? [];

  // Filters apply to the entries loaded so far (the list is fetched in pages).
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<ResultFilter>('all');
  const needle = query.trim().toLowerCase();
  const filtering = needle !== '' || result !== 'all';
  const shown = entries.filter(
    (entry) =>
      (result === 'all' || entry.outcome === result) &&
      (needle === '' ||
        [entry.method, entry.requestName, entry.url].some((value) =>
          value.toLowerCase().includes(needle),
        )),
  );
  const clearFilters = () => {
    setQuery('');
    setResult('all');
  };

  return (
    <main className="flex-1 p-6 lg:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">History</h1>
        {entries.length > 0 &&
          (confirmingClear ? (
            <span
              role="group"
              aria-label="Confirm clearing history"
              className="flex items-center gap-2 text-sm"
            >
              Delete all history?
              <button
                type="button"
                disabled={clear.isPending}
                onClick={() =>
                  clear.mutate(undefined, { onSuccess: () => setConfirmingClear(false) })
                }
                className="btn btn-danger btn-sm"
              >
                Confirm delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              className="btn btn-danger-outline btn-sm"
            >
              Clear history
            </button>
          ))}
      </div>

      <p className="field-hint mb-4">
        Your recent requests in this workspace. History keeps the method, the address without its
        query string, the result, the time and the size. It never keeps headers, bodies or query
        strings. Older entries are removed automatically.
      </p>

      {(remove.error || clear.error) && (
        <p role="alert" className="notice notice-danger mb-4">
          Could not change the history. Try again.
        </p>
      )}

      {history.isPending ? (
        <LoadingState label="Loading history…" />
      ) : history.error ? (
        <LoadError
          error={history.error}
          what="the history"
          onRetry={() => void history.refetch()}
        />
      ) : entries.length === 0 ? (
        <EmptyState title="No history yet">
          Nothing here yet. Requests you send will appear in this list.
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <label htmlFor="history-filter" className="field-label">
                Filter history
              </label>
              <input
                id="history-filter"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, address or method"
                autoComplete="off"
                className="input mt-1"
              />
            </div>
            <div>
              <label htmlFor="history-result" className="field-label">
                Result
              </label>
              <select
                id="history-result"
                value={result}
                onChange={(e) => setResult(e.target.value as ResultFilter)}
                className="input mt-1 w-auto"
              >
                <option value="all">All results</option>
                <option value="response">HTTP responses</option>
                <option value="transport_error">No response (transport failures)</option>
              </select>
            </div>
            {filtering && (
              <button type="button" onClick={clearFilters} className="btn btn-secondary">
                Clear filters
              </button>
            )}
          </div>

          {filtering && (
            <p role="status" className="field-hint mb-2">
              Showing {shown.length} of {entries.length} loaded{' '}
              {entries.length === 1 ? 'entry' : 'entries'}.
              {history.hasNextPage ? ' Load more to search older entries.' : ''}
            </p>
          )}

          {shown.length === 0 ? (
            <EmptyState title="No matching entries">
              Nothing in the loaded history matches your filters.
            </EmptyState>
          ) : (
            <ul className="card divide-y divide-line">
              {shown.map((entry) => {
                const label = entry.requestName || entry.url;
                return (
                  // Wide screens use fixed columns, so the status, time, size and date line up from
                  // row to row. On narrow screens the parts wrap instead.
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm md:grid md:grid-cols-[5.5rem_minmax(0,1fr)_15rem_4.5rem_4.5rem_10.5rem_auto]"
                  >
                    <MethodBadge method={entry.method} />
                    {/* A long name or address is cut with "…" (the full text is the tooltip). */}
                    <span className="min-w-48 flex-1 md:min-w-0">
                      {entry.savedRequestId ? (
                        <Link
                          to={`/requests/${entry.savedRequestId}`}
                          title={label}
                          className="link block truncate font-medium"
                        >
                          {label}
                        </Link>
                      ) : (
                        <span title={label} className="block truncate font-medium">
                          {label}
                        </span>
                      )}
                      {entry.requestName && (
                        <span
                          title={entry.url}
                          className="block truncate font-mono text-xs text-fg-secondary"
                        >
                          {entry.url}
                        </span>
                      )}
                    </span>
                    <span className="md:min-w-0">
                      <Outcome entry={entry} />
                    </span>
                    <span className="text-fg-secondary md:text-right md:tabular-nums">
                      {formatDuration(entry.durationMs)}
                    </span>
                    <span className="text-fg-secondary md:text-right md:tabular-nums">
                      {entry.responseBytes !== null ? formatBytes(entry.responseBytes) : '–'}
                    </span>
                    <time dateTime={entry.createdAt} className="text-fg-secondary md:tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()}
                    </time>
                    <button
                      type="button"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(entry.id)}
                      aria-label={`Delete history entry: ${entry.method} ${label}`}
                      className="btn btn-secondary btn-sm"
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {history.hasNextPage && (
            <button
              type="button"
              disabled={history.isFetchingNextPage}
              onClick={() => void history.fetchNextPage()}
              className="btn btn-secondary mt-4"
            >
              {history.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </button>
          )}
        </>
      )}
    </main>
  );
}
