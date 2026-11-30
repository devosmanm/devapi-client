import type { CollectionNode, FolderNode, HttpMethod, RequestSummary } from './types';

/** Where something sits: its collection and the folders between the collection and it. */
export type Location = { collection: CollectionNode; folderPath: FolderNode[] };

type Container = { folders: FolderNode[]; requests: RequestSummary[] };

export function findCollection(tree: CollectionNode[], collectionId: string) {
  return tree.find((collection) => collection.id === collectionId);
}

export function findFolder(
  tree: CollectionNode[],
  folderId: string,
): (Location & { folder: FolderNode }) | undefined {
  const search = (folders: FolderNode[], path: FolderNode[]): FolderNode[] | undefined => {
    for (const folder of folders) {
      const here = [...path, folder];
      if (folder.id === folderId) return here;
      const deeper = search(folder.folders, here);
      if (deeper) return deeper;
    }
    return undefined;
  };
  for (const collection of tree) {
    const path = search(collection.folders, []);
    if (path) return { collection, folderPath: path, folder: path[path.length - 1] as FolderNode };
  }
  return undefined;
}

export function findRequest(
  tree: CollectionNode[],
  requestId: string,
): (Location & { request: RequestSummary }) | undefined {
  const search = (
    container: Container,
    path: FolderNode[],
  ): { path: FolderNode[]; request: RequestSummary } | undefined => {
    const request = container.requests.find((item) => item.id === requestId);
    if (request) return { path, request };
    for (const folder of container.folders) {
      const found = search(folder, [...path, folder]);
      if (found) return found;
    }
    return undefined;
  };
  for (const collection of tree) {
    const found = search(collection, []);
    if (found) return { collection, folderPath: found.path, request: found.request };
  }
  return undefined;
}

/** All requests in a collection or folder, including those in nested folders. */
export function countRequests(container: Container): number {
  return (
    container.requests.length +
    container.folders.reduce((total, folder) => total + countRequests(folder), 0)
  );
}

/**
 * Keeps what matches a search. A collection or folder whose own name matches stays whole; otherwise
 * it stays only if something inside matches. Matches the name or the HTTP method, ignoring case.
 */
export function filterTree(tree: CollectionNode[], query: string): CollectionNode[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return tree;

  const requestMatches = (request: RequestSummary) =>
    request.name.toLowerCase().includes(needle) || request.method.toLowerCase().includes(needle);

  const filterFolders = (folders: FolderNode[]): FolderNode[] =>
    folders.flatMap((folder) => {
      if (folder.name.toLowerCase().includes(needle)) return [folder];
      const children = filterFolders(folder.folders);
      const requests = folder.requests.filter(requestMatches);
      return children.length > 0 || requests.length > 0
        ? [{ ...folder, folders: children, requests }]
        : [];
    });

  return tree.flatMap((collection) => {
    if (collection.name.toLowerCase().includes(needle)) return [collection];
    const folders = filterFolders(collection.folders);
    const requests = collection.requests.filter(requestMatches);
    return folders.length > 0 || requests.length > 0 ? [{ ...collection, folders, requests }] : [];
  });
}

export type SearchItem = {
  id: string;
  kind: 'collection' | 'folder' | 'request';
  label: string;
  /** Where it lives, for example "Users API / Auth". Empty for a collection. */
  detail: string;
  href: string;
  method?: HttpMethod;
};

/** Every collection, folder and request as one flat list, each with the address of its page. */
export function flattenTree(tree: CollectionNode[]): SearchItem[] {
  const items: SearchItem[] = [];
  const walk = (container: { folders: FolderNode[]; requests: RequestSummary[] }, path: string) => {
    for (const request of container.requests) {
      items.push({
        id: request.id,
        kind: 'request',
        label: request.name,
        detail: path,
        href: `/requests/${request.id}`,
        method: request.method,
      });
    }
    for (const folder of container.folders) {
      items.push({
        id: folder.id,
        kind: 'folder',
        label: folder.name,
        detail: path,
        href: `/folders/${folder.id}`,
      });
      walk(folder, `${path} / ${folder.name}`);
    }
  };
  for (const collection of tree) {
    items.push({
      id: collection.id,
      kind: 'collection',
      label: collection.name,
      detail: '',
      href: `/collections/${collection.id}`,
    });
    walk(collection, collection.name);
  }
  return items;
}

/**
 * Finds items for the command palette. Names that start with the text come first, then names that
 * contain it, then matches on the location or the HTTP method. With no text, collections are listed.
 */
export function searchItems(tree: CollectionNode[], query: string, limit = 12): SearchItem[] {
  const all = flattenTree(tree);
  const needle = query.trim().toLowerCase();
  if (needle === '') return all.filter((item) => item.kind === 'collection').slice(0, limit);

  const rank = (item: SearchItem): number => {
    const label = item.label.toLowerCase();
    if (label.startsWith(needle)) return 0;
    if (label.includes(needle)) return 1;
    if (item.detail.toLowerCase().includes(needle) || item.method?.toLowerCase().includes(needle))
      return 2;
    return 3;
  };
  return all
    .map((item) => ({ item, rank: rank(item) }))
    .filter((entry) => entry.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export type Sibling = { id: string; sortOrder: number };

/** The items next to a folder (same parent) in display order, and where this folder is among them. */
export function folderSiblings(tree: CollectionNode[], folderId: string) {
  const found = findFolder(tree, folderId);
  if (!found) return undefined;
  const parent = found.folderPath[found.folderPath.length - 2];
  const siblings = parent ? parent.folders : found.collection.folders;
  return { siblings, index: siblings.findIndex((folder) => folder.id === folderId) };
}

/** The requests next to a request (same folder or collection root) in display order. */
export function requestSiblings(tree: CollectionNode[], requestId: string) {
  const found = findRequest(tree, requestId);
  if (!found) return undefined;
  const parent = found.folderPath[found.folderPath.length - 1];
  const siblings = parent ? parent.requests : found.collection.requests;
  return { siblings, index: siblings.findIndex((request) => request.id === requestId) };
}

/**
 * The new order, as the full list of IDs, after moving one item a single step up or down among its
 * siblings. The whole list is what the server needs to set the order in one step, so a saved
 * number that is tied or has a gap can never make a move do nothing. An item already at the end
 * it is moving towards (or one that is not in the list) returns null.
 */
export function orderAfterMove(
  siblings: readonly { id: string }[],
  id: string,
  direction: 'up' | 'down',
): string[] | null {
  const from = siblings.findIndex((sibling) => sibling.id === id);
  const to = direction === 'up' ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= siblings.length) return null;
  const order = siblings.map((sibling) => sibling.id);
  const moved = order[from] as string;
  order[from] = order[to] as string;
  order[to] = moved;
  return order;
}

export type FolderOption = { id: string; label: string };

/**
 * A collection's folders as one flat list, labelled by path ("Auth / Tokens"). A folder named in
 * `excludeId` is left out together with everything inside it, so a folder cannot be offered as a
 * place to move into itself or into one of its own subfolders.
 */
export function folderOptions(
  folders: FolderNode[],
  excludeId?: string,
  prefix = '',
): FolderOption[] {
  return folders.flatMap((folder) => {
    if (folder.id === excludeId) return [];
    const label = `${prefix}${folder.name}`;
    return [{ id: folder.id, label }, ...folderOptions(folder.folders, excludeId, `${label} / `)];
  });
}
