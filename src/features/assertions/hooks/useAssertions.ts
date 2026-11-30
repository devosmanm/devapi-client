import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveWorkspaceId } from '../../auth';
import { historyKey } from '../../history';
import * as api from '../api/assertions.api';
import type { AssertionInput } from '../types';

const assertionsKey = (workspaceId: string | undefined, requestId: string) =>
  ['assertions', workspaceId, requestId] as const;

export function useAssertions(requestId: string) {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: assertionsKey(workspaceId, requestId),
    queryFn: () => api.fetchAssertions(workspaceId as string, requestId),
    enabled: workspaceId !== undefined,
    retry: false,
  });
}

export function useSaveAssertions(requestId: string) {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (assertions: AssertionInput[]) =>
      api.saveAssertions(workspaceId, requestId, assertions),
    onSuccess: (saved) => queryClient.setQueryData(assertionsKey(workspaceId, requestId), saved),
  });
}

export function useRunTest(requestId: string) {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (environmentId: string | undefined) =>
      api.runTest(workspaceId, requestId, environmentId),
    // A test is a real send: it shows up in the history.
    onSettled: () => queryClient.invalidateQueries({ queryKey: historyKey(workspaceId) }),
  });
}
