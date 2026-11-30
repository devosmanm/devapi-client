import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveWorkspaceId } from '../../auth';
import { collectionsKey } from '../../collections';
import * as api from '../api/requests.api';
import type { RequestFormValues, SavedRequest } from '../types';

export const requestKey = (workspaceId: string | undefined, requestId: string | undefined) =>
  ['requests', workspaceId, requestId] as const;

export function useRequest(requestId: string | undefined) {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: requestKey(workspaceId, requestId),
    queryFn: () => api.fetchRequest(workspaceId as string, requestId as string),
    enabled: workspaceId !== undefined && requestId !== undefined,
    retry: false,
  });
}

export function useRequestActions() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  const refreshTree = () =>
    queryClient.invalidateQueries({ queryKey: collectionsKey(workspaceId) });
  const remember = (saved: SavedRequest) =>
    queryClient.setQueryData(requestKey(workspaceId, saved.id), saved);

  return {
    create: useMutation({
      mutationFn: (v: {
        target: { collectionId: string; folderId: string | null };
        values: RequestFormValues;
      }) => api.createRequest(workspaceId, v.target, v.values),
      onSuccess: (saved) => {
        remember(saved);
        return refreshTree();
      },
    }),
    update: useMutation({
      mutationFn: (v: { id: string; changes: Partial<RequestFormValues> }) =>
        api.updateRequest(workspaceId, v.id, v.changes),
      onSuccess: (saved) => {
        remember(saved);
        return refreshTree();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.deleteRequest(workspaceId, id),
      onSuccess: (_data, id) => {
        queryClient.removeQueries({ queryKey: requestKey(workspaceId, id) });
        return refreshTree();
      },
    }),
    // Moving and reordering change where a request is, never what it contains. The saved request is
    // reloaded (so its breadcrumb is right) but it is not written into the cache directly.
    move: useMutation({
      mutationFn: (v: { id: string; collectionId: string; folderId: string | null }) =>
        api.relocateRequest(workspaceId, v.id, {
          collectionId: v.collectionId,
          folderId: v.folderId,
        }),
      onSuccess: (_saved, v) => {
        void queryClient.invalidateQueries({ queryKey: requestKey(workspaceId, v.id) });
        return refreshTree();
      },
    }),
    // One call sets the whole order, so it either all changes or nothing does.
    reorder: useMutation({
      mutationFn: (v: { collectionId: string; folderId: string | null; ids: string[] }) =>
        api.setRequestOrder(workspaceId, v),
      onSettled: () => refreshTree(),
    }),
    duplicate: useMutation({
      mutationFn: (id: string) => api.duplicateRequest(workspaceId, id),
      onSuccess: (saved) => {
        remember(saved);
        return refreshTree();
      },
    }),
  };
}
