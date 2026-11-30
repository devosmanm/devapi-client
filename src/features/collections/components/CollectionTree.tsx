import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import type { CollectionNode, FolderNode, RequestSummary } from '../types';
import { ContainerRow } from './ContainerRow';
import { MethodBadge } from '../../../components/MethodBadge';

/** Supplied by the app: extra controls (a menu) for one request row. Keeps this feature free of imports from `requests`. */
export type RequestActions = (request: RequestSummary) => ReactNode;

type TreeOptions = { searching: boolean; requestActions?: RequestActions | undefined };

function RequestItem({
  request,
  requestActions,
}: {
  request: RequestSummary;
  requestActions?: RequestActions | undefined;
}) {
  return (
    <li className="group flex flex-wrap items-center">
      <NavLink
        to={`/requests/${request.id}`}
        className={({ isActive }) =>
          `flex min-w-0 flex-1 items-center gap-2 rounded-md border-l-2 px-2 py-1 text-sm transition-colors ${
            isActive
              ? 'border-brand-600 bg-brand-50 font-medium text-brand-700'
              : 'border-transparent font-medium text-neutral-700 hover:bg-brand-50/70 hover:text-brand-700'
          }`
        }
      >
        <MethodBadge method={request.method} className="method-badge-subtle" />
        <span className="truncate">{request.name}</span>
      </NavLink>
      {requestActions?.(request)}
    </li>
  );
}

function FolderItem({
  folder,
  collectionId,
  options,
}: {
  folder: FolderNode;
  collectionId: string;
  options: TreeOptions;
}) {
  return (
    <ContainerRow
      kind="folder"
      id={folder.id}
      collectionId={collectionId}
      name={folder.name}
      forceExpanded={options.searching}
    >
      {folder.folders.map((child) => (
        <FolderItem key={child.id} folder={child} collectionId={collectionId} options={options} />
      ))}
      {folder.requests.map((request) => (
        <RequestItem key={request.id} request={request} requestActions={options.requestActions} />
      ))}
    </ContainerRow>
  );
}

export function CollectionTree({
  collections,
  searching = false,
  requestActions,
}: {
  collections: CollectionNode[];
  searching?: boolean;
  requestActions?: RequestActions | undefined;
}) {
  const options: TreeOptions = { searching, requestActions };
  return (
    <ul aria-label="Collections" className="space-y-1">
      {collections.map((collection) => (
        <ContainerRow
          key={collection.id}
          kind="collection"
          id={collection.id}
          collectionId={collection.id}
          name={collection.name}
          forceExpanded={searching}
        >
          {collection.folders.map((folder) => (
            <FolderItem
              key={folder.id}
              folder={folder}
              collectionId={collection.id}
              options={options}
            />
          ))}
          {collection.requests.map((request) => (
            <RequestItem key={request.id} request={request} requestActions={requestActions} />
          ))}
        </ContainerRow>
      ))}
    </ul>
  );
}
