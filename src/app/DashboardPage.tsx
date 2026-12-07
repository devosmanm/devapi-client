import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { LoadingState } from '../components/Skeleton';
import { useSession } from '../features/auth';
import { countRequests, NewCollectionControl, useCollectionTree } from '../features/collections';
import { Outcome, useHistory } from '../features/history';
import { useRequestTabs } from '../features/requests';
import { tabHref } from '../features/requests/tabs/tabs-state';
import { formatDuration } from '../lib/format';
import { MethodBadge } from '../components/MethodBadge';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The request tabs that are open (including ones reopened after a reload), so they are easy to find. */
function OpenRequests() {
  const { tabs, meta } = useRequestTabs();
  if (tabs.length === 0) return null;
  return (
    <section aria-labelledby="open-requests-heading">
      <h2 id="open-requests-heading" className="mb-2 text-base font-semibold">
        Open requests
      </h2>
      <ul className="card divide-y divide-line">
        {tabs.map((tab) => {
          const info = meta[tab.key];
          return (
            <li key={tab.key}>
              <Link
                to={tabHref(tab)}
                className="flex items-center gap-3 p-3 text-sm hover:bg-surface-subtle"
              >
                {info?.method && <MethodBadge method={info.method} />}
                <span className="truncate font-medium">{info?.title ?? 'Loading…'}</span>
                {info?.dirty && (
                  <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning">
                    Unsaved changes
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Recent runs, shown only when there are some. History itself holds the full list and filters. */
function RecentActivity() {
  const history = useHistory();
  const entries = history.data?.pages[0]?.items.slice(0, 5) ?? [];
  if (entries.length === 0) return null;

  return (
    <section aria-labelledby="recent-heading">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="recent-heading" className="text-base font-semibold">
          Recent activity
        </h2>
        <Link to="/history" className="link text-sm">
          View all history
        </Link>
      </div>
      <ul className="card @container divide-y divide-line">
        {entries.map((entry) => (
          // Narrow: method and name on top, the result underneath. Wide: one line in columns.
          <li
            key={entry.id}
            className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 p-3 text-sm @min-[560px]:grid-cols-[4.5rem_minmax(0,1fr)_auto_4.5rem]"
          >
            <MethodBadge method={entry.method} />
            <span className="truncate font-medium">{entry.requestName || entry.url}</span>
            <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 @min-[560px]:contents">
              <Outcome entry={entry} />
              <span className="text-xs tabular-nums text-fg-secondary @min-[560px]:text-right @min-[560px]:text-sm">
                {formatDuration(entry.durationMs)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardPage() {
  const { data: session } = useSession();
  const { data: collections, isPending } = useCollectionTree();
  const empty = collections !== undefined && collections.length === 0;

  return (
    <main className="flex-1 space-y-6 p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">Workspace</p>
          <h1 className="text-2xl font-semibold text-fg">
            {session?.workspaces[0]?.name ?? 'Workspace'}
          </h1>
        </div>
        {!empty && (
          <Link to="/requests/new" className="btn btn-primary">
            New request
          </Link>
        )}
      </header>

      {isPending ? (
        <LoadingState label="Loading your collections…" />
      ) : empty ? (
        <section className="card max-w-md p-6">
          <h2 className="text-base font-semibold">Create your first collection</h2>
          <p className="mt-1 text-sm text-fg-secondary">
            A collection groups related requests, such as all the endpoints of one API. Add folders
            inside it to organize further.
          </p>
          <div className="mt-4">
            <NewCollectionControl startOpen />
          </div>
        </section>
      ) : collections ? (
        <>
          <section aria-labelledby="collections-heading">
            <h2 id="collections-heading" className="mb-2 text-base font-semibold">
              Collections
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {collections.map((collection) => (
                <li key={collection.id}>
                  <Link
                    to={`/collections/${collection.id}`}
                    className="card block p-4 transition-colors hover:border-brand-300"
                  >
                    <span className="block truncate font-medium">{collection.name}</span>
                    <span className="mt-1 block text-sm text-fg-muted">
                      {plural(countRequests(collection), 'request', 'requests')} ·{' '}
                      {plural(collection.folders.length, 'folder', 'folders')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <OpenRequests />
          <RecentActivity />
        </>
      ) : (
        <EmptyState title="Could not load your collections">Use the sidebar to retry.</EmptyState>
      )}
    </main>
  );
}
