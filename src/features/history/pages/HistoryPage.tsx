import { useState } from 'react';
import { EmptyState } from '../../../components/EmptyState';
import { LoadError } from '../../../components/LoadError';
import { LoadingState } from '../../../components/Skeleton';
import { HistoryDetails } from '../components/HistoryDetails';
import { HistoryRow } from '../components/HistoryRow';
import { useHistory, useHistoryActions } from '../hooks/useHistory';
import { HelpTip } from '../../help';
import { SEARCH_MAX } from '../../../lib/limits';

type ResultFilter = 'all' | 'response' | 'transport_error';

export function HistoryPage() {
  const history = useHistory();
  const { remove, clear } = useHistoryActions();
  const [confirmingClear, setConfirmingClear] = useState(false);

  const entries = history.data?.pages.flatMap((page) => page.items) ?? [];
  // Looked up by id, so the popup closes by itself if its entry is removed.
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const details = entries.find((entry) => entry.id === detailsId);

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
    <>
      {/* The layout follows the width of this area (not of the window), so an open sidebar counts too. */}
      <main className="@container flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">History</h1>
            <HelpTip topic="history" />
          </div>
          {entries.length > 0 &&
            (confirmingClear ? (
              <span
                role="group"
                aria-label="Confirm clearing history"
                className="flex flex-wrap items-center gap-2 text-sm"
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

        <p className="field-hint mb-4 max-w-3xl">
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
            <div className="mb-3 grid gap-3 @min-[480px]:flex @min-[480px]:flex-wrap @min-[480px]:items-end">
              <div className="@min-[480px]:min-w-56 @min-[480px]:flex-1">
                <label htmlFor="history-filter" className="field-label">
                  Filter history
                </label>
                <input
                  id="history-filter"
                  maxLength={SEARCH_MAX}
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
                  className="input mt-1 @min-[480px]:w-auto"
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
              <ul className="card divide-y divide-line overflow-hidden">
                {shown.map((entry) => (
                  <HistoryRow
                    key={entry.id}
                    entry={entry}
                    deleting={remove.isPending}
                    onDetails={() => setDetailsId(entry.id)}
                    onDelete={() => remove.mutate(entry.id)}
                  />
                ))}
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
      {/* Outside the width container, so the popup covers the whole window. */}
      {details && <HistoryDetails entry={details} onClose={() => setDetailsId(null)} />}
    </>
  );
}
