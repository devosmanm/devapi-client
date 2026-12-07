import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveWorkspaceId } from '../../auth';
import * as api from '../api/collections.api';

export const collectionsKey = (workspaceId: string | undefined) =>
  ['collections', workspaceId] as const;

export function useCollectionTree() {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: collectionsKey(workspaceId),
    queryFn: () => api.fetchCollectionTree(workspaceId as string),
    enabled: workspaceId !== undefined,
  });
}

/** Every structural change refreshes the tree afterwards, so the sidebar always matches the server. */
export function useCollectionActions() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: collectionsKey(workspaceId) });

  return {
    createCollection: useMutation({
      mutationFn: (name: string) => api.createCollection(workspaceId, name),
      onSuccess: refresh,
    }),
    importPostman: useMutation({
      mutationFn: (collection: object) => api.importPostmanCollection(workspaceId, collection),
      onSuccess: refresh,
    }),
    renameCollection: useMutation({
      mutationFn: (v: { id: string; name: string }) =>
        api.renameCollection(workspaceId, v.id, v.name),
      onSuccess: refresh,
    }),
    deleteCollection: useMutation({
      mutationFn: (id: string) => api.deleteCollection(workspaceId, id),
      onSuccess: refresh,
    }),
    createFolder: useMutation({
      mutationFn: (v: { collectionId: string; parentFolderId: string | null; name: string }) =>
        api.createFolder(workspaceId, v.collectionId, v.name, v.parentFolderId),
      onSuccess: refresh,
    }),
    renameFolder: useMutation({
      mutationFn: (v: { id: string; name: string }) => api.renameFolder(workspaceId, v.id, v.name),
      onSuccess: refresh,
    }),
    moveFolder: useMutation({
      mutationFn: (v: { id: string; parentFolderId: string | null }) =>
        api.updateFolder(workspaceId, v.id, { parentFolderId: v.parentFolderId }),
      onSuccess: refresh,
    }),
    // One call sets the whole order, so it either all changes or nothing does. The tree is reloaded
    // either way, so the sidebar always shows what the server holds.
    reorderFolders: useMutation({
      mutationFn: (v: { collectionId: string; parentFolderId: string | null; ids: string[] }) =>
        api.setFolderOrder(workspaceId, v),
      onSettled: refresh,
    }),
    deleteFolder: useMutation({
      mutationFn: (id: string) => api.deleteFolder(workspaceId, id),
      onSuccess: refresh,
    }),
  };
}
