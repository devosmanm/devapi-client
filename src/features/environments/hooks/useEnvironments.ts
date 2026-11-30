import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useActiveWorkspaceId } from '../../auth';
import * as api from '../api/environments.api';
import type { Variable } from '../types';

export const environmentsKey = (workspaceId: string | undefined) =>
  ['environments', workspaceId] as const;
export const environmentKey = (workspaceId: string | undefined, id: string | undefined) =>
  ['environments', workspaceId, id] as const;

export function useEnvironments() {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: environmentsKey(workspaceId),
    queryFn: () => api.fetchEnvironments(workspaceId as string),
    enabled: workspaceId !== undefined,
    retry: false,
  });
}

export function useEnvironment(id: string | undefined) {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: environmentKey(workspaceId, id),
    queryFn: () => api.fetchEnvironment(workspaceId as string, id as string),
    enabled: workspaceId !== undefined && id !== undefined,
    retry: false,
  });
}

export function useEnvironmentActions() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  const refreshList = () =>
    queryClient.invalidateQueries({ queryKey: environmentsKey(workspaceId) });

  return {
    create: useMutation({
      mutationFn: (name: string) => api.createEnvironment(workspaceId, name),
      onSuccess: (created) => {
        queryClient.setQueryData(environmentKey(workspaceId, created.id), created);
        return refreshList();
      },
    }),
    update: useMutation({
      mutationFn: (v: { id: string; changes: { name?: string; variables?: Variable[] } }) =>
        api.updateEnvironment(workspaceId, v.id, v.changes),
      onSuccess: (saved) => {
        queryClient.setQueryData(environmentKey(workspaceId, saved.id), saved);
        return refreshList();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.deleteEnvironment(workspaceId, id),
      onSuccess: (_data, id) => {
        queryClient.removeQueries({ queryKey: environmentKey(workspaceId, id) });
        return refreshList();
      },
    }),
  };
}

// The chosen environment is remembered in this browser, per workspace. It is only a convenience:
// the server checks that the environment belongs to the workspace on every send.
const storageKey = (workspaceId: string) => `devapi.activeEnvironment.${workspaceId}`;

// Several request tabs can be open at once, each with its own copy of this hook. When one changes
// the choice, the others are told, so no hidden tab keeps sending with a different environment.
const CHANGED = 'devapi:active-environment-changed';

function readChoice(workspaceId: string | undefined): string | null {
  if (!workspaceId) return null;
  try {
    return window.localStorage.getItem(storageKey(workspaceId));
  } catch {
    return null; // storage can be blocked; the choice then lasts only for this page
  }
}

/**
 * The environment chosen for sending. If the remembered choice no longer exists (deleted, or
 * another workspace), it counts as "no environment" rather than failing.
 */
export function useActiveEnvironment() {
  const workspaceId = useActiveWorkspaceId();
  const list = useEnvironments();
  const [chosen, setChosen] = useState<string | null>(() => readChoice(workspaceId));

  useEffect(() => {
    const sync = () => setChosen(readChoice(workspaceId));
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, [workspaceId]);

  const choice = chosen ?? readChoice(workspaceId);
  const id = list.data?.some((env) => env.id === choice) ? choice : null;
  const details = useEnvironment(id ?? undefined);

  const choose = useCallback(
    (next: string | null) => {
      setChosen(next);
      if (!workspaceId) return;
      try {
        if (next === null) window.localStorage.removeItem(storageKey(workspaceId));
        else window.localStorage.setItem(storageKey(workspaceId), next);
      } catch {
        /* ignore: see above */
      }
      window.dispatchEvent(new Event(CHANGED));
    },
    [workspaceId],
  );

  return {
    id,
    choose,
    summaries: list.data ?? [],
    listLoading: list.isPending,
    /** The chosen environment with its variables (secrets masked), once loaded. */
    current: id ? (details.data ?? null) : null,
  };
}
export type ActiveEnvironment = ReturnType<typeof useActiveEnvironment>;
