import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Breadcrumbs, type Crumb } from '../../../components/Breadcrumbs';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/Skeleton';
import { containerHref } from '../components/ContainerRow';
import { InlineNameForm } from '../components/InlineNameForm';
import { useCollectionActions, useCollectionTree } from '../hooks/useCollections';
import { countRequests, findCollection, findFolder } from '../tree-utils';
import type { CollectionNode, FolderNode, RequestSummary } from '../types';
import { MethodBadge } from '../../../components/MethodBadge';

type View = {
  title: string;
  description: string | null;
  crumbs: Crumb[];
  collectionId: string;
  folderId: string | null;
  folders: FolderNode[];
  requests: RequestSummary[];
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What a collection or folder holds: its folders and requests, with a clear way to add more. */
function ContainerPage({ view }: { view: View }) {
  const { createFolder } = useCollectionActions();
  const [creatingFolder, setCreatingFolder] = useState(false);

  const newRequest = new URLSearchParams({ collectionId: view.collectionId });
  if (view.folderId) newRequest.set('folderId', view.folderId);
  const newRequestTo = `/requests/new?${newRequest.toString()}`;

  const total = countRequests(view);
  const runTo = `${
    view.folderId
      ? containerHref('folder', view.folderId)
      : containerHref('collection', view.collectionId)
  }/run`;
  const empty = view.folders.length === 0 && view.requests.length === 0;

  const newFolderButton = (
    <button type="button" onClick={() => setCreatingFolder(true)} className="btn btn-secondary">
      New folder
    </button>
  );

  return (
    <main className="flex-1 space-y-6 p-6 lg:p-8">
      <header className="space-y-2">
        <Breadcrumbs items={view.crumbs} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold">{view.title}</h1>
            {view.description && (
              <p className="mt-1 max-w-prose text-fg-secondary">{view.description}</p>
            )}
            <p className="mt-1 text-sm text-fg-muted">
              {plural(total, 'request', 'requests')} ·{' '}
              {plural(view.folders.length, 'folder', 'folders')}
            </p>
          </div>
          <div className="flex gap-2">
            <Link to={newRequestTo} className="btn btn-primary">
              New request
            </Link>
            {total > 0 && (
              <Link to={runTo} className="btn btn-secondary">
                Run
              </Link>
            )}
            {!empty && newFolderButton}
          </div>
        </div>
      </header>

      {creatingFolder && (
        <div className="card max-w-sm p-4">
          <InlineNameForm
            label="Folder name"
            submitLabel="Create folder"
            pending={createFolder.isPending}
            error={createFolder.error}
            onCancel={() => setCreatingFolder(false)}
            onSubmit={(name) =>
              createFolder.mutate(
                { collectionId: view.collectionId, parentFolderId: view.folderId, name },
                { onSuccess: () => setCreatingFolder(false) },
              )
            }
          />
        </div>
      )}

      {empty ? (
        <EmptyState
          title="Nothing here yet"
          action={
            <>
              <Link to={newRequestTo} className="btn btn-primary">
                Create request
              </Link>
              {newFolderButton}
            </>
          }
        >
          Create a request straight away, or add a folder first to group related requests.
        </EmptyState>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {view.folders.length > 0 && (
            <section aria-labelledby="folders-heading">
              <h2 id="folders-heading" className="mb-2 text-base font-semibold">
                Folders
              </h2>
              <ul className="card divide-y divide-line">
                {view.folders.map((folder) => (
                  <li key={folder.id}>
                    <Link
                      to={containerHref('folder', folder.id)}
                      className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-surface-subtle"
                    >
                      <span className="truncate font-medium">{folder.name}</span>
                      <span className="shrink-0 text-fg-muted">
                        {plural(countRequests(folder), 'request', 'requests')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {view.requests.length > 0 && (
            <section aria-labelledby="requests-heading">
              <h2 id="requests-heading" className="mb-2 text-base font-semibold">
                Requests
              </h2>
              <ul className="card divide-y divide-line">
                {view.requests.map((request) => (
                  <li key={request.id}>
                    <Link
                      to={`/requests/${request.id}`}
                      className="flex items-center gap-3 p-3 text-sm hover:bg-surface-subtle"
                    >
                      <MethodBadge method={request.method} />
                      <span className="truncate font-medium">{request.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return <main className="flex-1 p-6 lg:p-8">{children}</main>;
}

/** Shared loading, error and not-found handling for both landing pages. */
function useView(find: (tree: CollectionNode[]) => View | undefined): {
  state?: ReactNode;
  view?: View;
} {
  const query = useCollectionTree();
  if (query.isPending) {
    return {
      state: (
        <Frame>
          <LoadingState label="Loading…" />
        </Frame>
      ),
    };
  }
  if (query.isError) {
    return {
      state: (
        <Frame>
          <div role="alert" className="notice notice-danger">
            <p>Could not load your collections.</p>
            <button
              type="button"
              className="link mt-2 font-medium"
              onClick={() => void query.refetch()}
            >
              Retry
            </button>
          </div>
        </Frame>
      ),
    };
  }
  const view = find(query.data);
  if (!view) {
    return {
      state: (
        <Frame>
          <div role="alert" className="notice notice-danger">
            <p>This collection or folder no longer exists.</p>
            <Link to="/dashboard" className="link mt-2 inline-block font-medium">
              Back to the dashboard
            </Link>
          </div>
        </Frame>
      ),
    };
  }
  return { view };
}

export function CollectionPage() {
  const { collectionId = '' } = useParams();
  const { state, view } = useView((tree) => {
    const collection = findCollection(tree, collectionId);
    if (!collection) return undefined;
    return {
      title: collection.name,
      description: collection.description,
      crumbs: [{ label: 'Dashboard', to: '/dashboard' }, { label: collection.name }],
      collectionId: collection.id,
      folderId: null,
      folders: collection.folders,
      requests: collection.requests,
    };
  });
  return view ? <ContainerPage view={view} /> : state;
}

export function FolderPage() {
  const { folderId = '' } = useParams();
  const { state, view } = useView((tree) => {
    const found = findFolder(tree, folderId);
    if (!found) return undefined;
    return {
      title: found.folder.name,
      description: null,
      crumbs: [
        { label: 'Dashboard', to: '/dashboard' },
        { label: found.collection.name, to: containerHref('collection', found.collection.id) },
        ...found.folderPath.map((folder) => ({
          label: folder.name,
          to: containerHref('folder', folder.id),
        })),
      ],
      collectionId: found.collection.id,
      folderId: found.folder.id,
      folders: found.folder.folders,
      requests: found.folder.requests,
    };
  });
  return view ? <ContainerPage view={view} /> : state;
}
