import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useActiveWorkspaceId } from '../../auth';
import { environmentsKey } from '../../environments';
import { historyKey } from '../../history';
import type { RequestFormValues } from '../../requests/types';
import { sendRequest } from '../api/execution.api';

/** True when the user (or leaving the page) cancelled the request, so it is not an error. */
export function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function useSendRequest() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  const controller = useRef<AbortController | null>(null);

  const mutation = useMutation({
    mutationFn: (input: {
      values: RequestFormValues;
      requestId?: string;
      environmentId?: string;
    }) => {
      controller.current?.abort();
      const next = new AbortController();
      controller.current = next;
      return sendRequest(workspaceId, input, next.signal);
    },
    // A run adds a history entry (or, if it was refused, none): refresh either way. It may also
    // have saved values from the response into an environment, so those are read again too.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: historyKey(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: environmentsKey(workspaceId) }),
      ]),
  });

  const cancel = useCallback(() => controller.current?.abort(), []);
  // Leaving the page stops the request, so nothing keeps running unseen.
  useEffect(() => () => controller.current?.abort(), []);

  return {
    send: mutation.mutate,
    cancel,
    reset: mutation.reset,
    isSending: mutation.isPending,
    result: mutation.data,
    error: mutation.error,
  };
}
