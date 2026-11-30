import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveWorkspaceId } from '../../auth';
import * as api from '../api/history.api';

export const historyKey = (workspaceId: string | undefined) => ['history', workspaceId] as const;

export function useHistory() {
  const workspaceId = useActiveWorkspaceId();
  return useInfiniteQuery({
    queryKey: historyKey(workspaceId),
    queryFn: ({ pageParam }) => api.fetchHistory(workspaceId as string, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: workspaceId !== undefined,
    retry: false,
  });
}

export function useHistoryActions() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: historyKey(workspaceId) });

  return {
    remove: useMutation({
      mutationFn: (id: string) => api.deleteHistoryEntry(workspaceId, id),
      onSuccess: refresh,
    }),
    clear: useMutation({
      mutationFn: () => api.clearHistory(workspaceId),
      onSuccess: refresh,
    }),
  };
}
