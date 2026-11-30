import { useLocation } from 'react-router-dom';
import { findFolder, findRequest } from '../tree-utils';
import type { CollectionNode } from '../types';

export type TreeContext = {
  collectionId: string;
  /** The folder the user is in, or null at the collection root. */
  folderId: string | null;
  /** A short name for the place, used in labels. */
  label: string;
};

/**
 * Where the user currently is in the collection tree, taken from the address and the loaded tree.
 * It decides where "New request" and "New folder" create things. No place is known on pages such
 * as the dashboard or History.
 */
export function useTreeContext(tree: CollectionNode[] | undefined): TreeContext | null {
  const { pathname, search } = useLocation();
  if (!tree) return null;

  const collection = /^\/collections\/([^/]+)$/.exec(pathname)?.[1];
  if (collection) {
    const found = tree.find((item) => item.id === collection);
    return found ? { collectionId: found.id, folderId: null, label: found.name } : null;
  }

  const folder = /^\/folders\/([^/]+)$/.exec(pathname)?.[1];
  if (folder) {
    const found = findFolder(tree, folder);
    return found
      ? { collectionId: found.collection.id, folderId: found.folder.id, label: found.folder.name }
      : null;
  }

  if (pathname === '/requests/new') {
    const params = new URLSearchParams(search);
    const collectionId = params.get('collectionId');
    const found = tree.find((item) => item.id === collectionId);
    if (!found) return null;
    const folderId = params.get('folderId');
    const inFolder = folderId ? findFolder(tree, folderId) : undefined;
    return {
      collectionId: found.id,
      folderId: inFolder ? inFolder.folder.id : null,
      label: inFolder ? inFolder.folder.name : found.name,
    };
  }

  const request = /^\/requests\/([^/]+)$/.exec(pathname)?.[1];
  if (request) {
    const found = findRequest(tree, request);
    if (!found) return null;
    const parent = found.folderPath[found.folderPath.length - 1];
    return {
      collectionId: found.collection.id,
      folderId: parent?.id ?? null,
      label: parent?.name ?? found.collection.name,
    };
  }

  return null;
}

/** The address of the new-request page for a place (or the chooser when there is none). */
export function newRequestHref(context: TreeContext | null): string {
  if (!context) return '/requests/new';
  const params = new URLSearchParams({ collectionId: context.collectionId });
  if (context.folderId) params.set('folderId', context.folderId);
  return `/requests/new?${params.toString()}`;
}
