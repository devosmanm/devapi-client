import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Breadcrumbs, type Crumb } from '../../../components/Breadcrumbs';
import { LoadError } from '../../../components/LoadError';
import { LoadingState } from '../../../components/Skeleton';
import {
  containerHref,
  findCollection,
  findFolder,
  useCollectionTree,
  type CollectionNode,
} from '../../collections';
import { EnvironmentSelector, useActiveEnvironment } from '../../environments';
import { useRequestTabs } from '../../requests';
import { RunRow } from '../components/RunRow';
import { useRunner, type Run } from '../hooks/useRunner';
import { runItems, type RunItem } from '../run-sequence';
import { HelpTip } from '../../help';

type Place = { name: string; crumbs: Crumb[]; items: RunItem[] };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Above this many, a run usually meets the server's per-minute sending limit. */
const LARGE_RUN = 60;

/** The chosen order, keeping up with requests added or removed since it was chosen. */
function inOrder(items: RunItem[], order: string[] | null): RunItem[] {
  if (!order) return items;
  const byId = new Map(items.map((item) => [item.id, item]));
  const known = order.flatMap((id) => byId.get(id) ?? []);
  const chosen = new Set(order);
  return [...known, ...items.filter((item) => !chosen.has(item.id))];
}

function Summary({ run }: { run: Run }) {
  const steps = Object.values(run.steps);
  const count = (status: string) => steps.filter((step) => step.status === status).length;
  const done = count('passed') + count('failed');
  const totals = `${count('passed')} passed, ${count('failed')} failed, ${count('not_run')} not run.`;
  const { end } = run;
  const lead =
    end === null
      ? `Running: ${done} of ${steps.length} done.`
      : end.reason === 'finished'
        ? `Finished. ${totals}`
        : end.reason === 'stopped'
          ? `Stopped. ${totals}`
          : end.reason === 'first_failure'
            ? `Stopped at the first failure. ${totals}`
            : `The run could not continue: ${end.message} ${totals}`;
  const bad = end !== null && (end.reason === 'error' || count('failed') > 0);
  return (
    <p
      role="status"
      aria-label="Run result"
      className={`rounded-md border px-3 py-2 text-sm font-medium ${
        bad ? 'notice-warning' : 'border-line bg-surface-subtle'
      }`}
    >
      {lead}
    </p>
  );
}

function Runner({ place }: { place: Place }) {
  const environment = useActiveEnvironment();
  const { tabs, meta } = useRequestTabs();
  const { run, running, waiting, start, stop } = useRunner();
  const [order, setOrder] = useState<string[] | null>(null);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [stopOnFailure, setStopOnFailure] = useState(false);

  const items = inOrder(place.items, order);
  const selected = items.filter((item) => !excluded.has(item.id));
  const unsaved = tabs.filter(
    (tab) => tab.requestId && meta[tab.key]?.dirty && selected.some((i) => i.id === tab.requestId),
  ).length;

  function move(index: number, direction: -1 | 1) {
    const ids = items.map((item) => item.id);
    const other = index + direction;
    [ids[index], ids[other]] = [ids[other] as string, ids[index] as string];
    setOrder(ids);
  }

  function include(id: string, included: boolean) {
    const next = new Set(excluded);
    if (included) next.delete(id);
    else next.add(id);
    setExcluded(next);
  }

  return (
    <main className="flex-1 space-y-5 p-6 lg:p-8">
      <header className="space-y-2">
        <Breadcrumbs items={place.crumbs} />
        <div className="flex items-center gap-2">
          <h1 className="break-words text-2xl font-semibold">Run: {place.name}</h1>
          <HelpTip topic="runner" />
        </div>
        <p className="max-w-prose text-sm text-fg-secondary">
          Sends the saved requests one after another, including ones that change or delete data.
          Values saved by one request can be used by the next. A request passes if its tests pass,
          or, without tests, if the status is below 400. Keep this page open: leaving it stops the
          run.
        </p>
      </header>

      <fieldset disabled={running} className="flex flex-wrap items-center gap-4">
        <EnvironmentSelector active={environment} />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={stopOnFailure}
            onChange={(event) => setStopOnFailure(event.target.checked)}
          />
          Stop at the first failure
        </label>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <button type="button" onClick={stop} className="btn btn-secondary">
            Stop
          </button>
        ) : (
          <button
            type="button"
            disabled={selected.length === 0 || environment.listLoading}
            onClick={() =>
              void start(selected, {
                environmentId: environment.id ?? undefined,
                stopOnFailure,
              })
            }
            className="btn btn-primary"
          >
            Run {plural(selected.length, 'request')}
          </button>
        )}
        {!running && excluded.size > 0 && (
          <button type="button" onClick={() => setExcluded(new Set())} className="link text-sm">
            Include all
          </button>
        )}
      </div>

      {unsaved > 0 && (
        <p className="notice notice-warning text-sm">
          {plural(unsaved, 'request')} in this run {unsaved === 1 ? 'has' : 'have'} unsaved changes
          in an open tab. The run uses the saved version.
        </p>
      )}
      {selected.length > LARGE_RUN && !run && (
        <p className="field-hint text-sm">
          The server limits how many requests can be sent each minute, so a run this large pauses
          along the way.
        </p>
      )}
      {run && <Summary run={run} />}
      {waiting && (
        <p role="status" className="field-hint text-sm">
          Waiting for the sending limit, then carrying on…
        </p>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-fg-muted">There are no requests here yet.</p>
      ) : (
        <ol aria-label="Requests in this run" className="card divide-y divide-line">
          {items.map((item, index) => (
            <RunRow
              key={item.id}
              item={item}
              step={run?.steps[item.id]}
              included={!excluded.has(item.id)}
              locked={running}
              first={index === 0}
              last={index === items.length - 1}
              onInclude={(value) => include(item.id, value)}
              onMove={(direction) => move(index, direction)}
            />
          ))}
        </ol>
      )}
    </main>
  );
}

function RunPage({ find }: { find: (tree: CollectionNode[]) => Place | undefined }) {
  const tree = useCollectionTree();
  if (tree.isPending) {
    return (
      <main className="flex-1 p-6 lg:p-8">
        <LoadingState label="Loading…" />
      </main>
    );
  }
  if (tree.isError) {
    return (
      <main className="flex-1 p-6 lg:p-8">
        <LoadError error={tree.error} what="your collections" onRetry={() => void tree.refetch()} />
      </main>
    );
  }
  const place = find(tree.data);
  if (!place) {
    return (
      <main className="flex-1 p-6 lg:p-8">
        <div role="alert" className="notice notice-danger">
          <p>This collection or folder no longer exists.</p>
          <Link to="/dashboard" className="link mt-2 inline-block font-medium">
            Back to the dashboard
          </Link>
        </div>
      </main>
    );
  }
  return <Runner place={place} />;
}

export function RunCollectionPage() {
  const { collectionId = '' } = useParams();
  return (
    <RunPage
      key={collectionId}
      find={(tree) => {
        const collection = findCollection(tree, collectionId);
        if (!collection) return undefined;
        return {
          name: collection.name,
          crumbs: [
            { label: 'Dashboard', to: '/dashboard' },
            { label: collection.name, to: containerHref('collection', collection.id) },
            { label: 'Run' },
          ],
          items: runItems(collection),
        };
      }}
    />
  );
}

export function RunFolderPage() {
  const { folderId = '' } = useParams();
  return (
    <RunPage
      key={folderId}
      find={(tree) => {
        const found = findFolder(tree, folderId);
        if (!found) return undefined;
        return {
          name: found.folder.name,
          crumbs: [
            { label: 'Dashboard', to: '/dashboard' },
            { label: found.collection.name, to: containerHref('collection', found.collection.id) },
            ...found.folderPath.map((folder) => ({
              label: folder.name,
              to: containerHref('folder', folder.id),
            })),
            { label: 'Run' },
          ],
          items: runItems(found.folder),
        };
      }}
    />
  );
}
