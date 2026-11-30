import type { Crumb } from '../../../components/Breadcrumbs';
import { containerHref, findCollection, findFolder, useCollectionTree } from '../../collections';

/**
 * Where a request lives: its collection and folders (each a link), then `leaf` as the current
 * page. Returns nothing until the collection tree has loaded, so the page never shows a wrong path.
 */
export function useRequestCrumbs(
  collectionId: string | null,
  folderId: string | null,
  leaf: string,
): Crumb[] | undefined {
  const { data } = useCollectionTree();
  if (!data || !collectionId) return undefined;
  const collection = findCollection(data, collectionId);
  if (!collection) return undefined;
  const folders = folderId ? (findFolder(data, folderId)?.folderPath ?? []) : [];
  return [
    { label: collection.name, to: containerHref('collection', collection.id) },
    ...folders.map((folder) => ({ label: folder.name, to: containerHref('folder', folder.id) })),
    { label: leaf },
  ];
}
