import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useActiveWorkspaceId } from '../../auth';
import * as api from '../api/documentation.api';

export const documentationKey = (workspaceId: string | undefined) =>
  ['documentation', workspaceId] as const;
const projectKey = (workspaceId: string | undefined, id: string | undefined) =>
  ['documentation', workspaceId, id] as const;

export function useProjects() {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: documentationKey(workspaceId),
    queryFn: () => api.fetchProjects(workspaceId as string),
    enabled: workspaceId !== undefined,
    retry: false,
  });
}

export function useProject(id: string | undefined) {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: projectKey(workspaceId, id),
    queryFn: () => api.fetchProject(workspaceId as string, id as string),
    enabled: workspaceId !== undefined && id !== undefined,
    retry: false,
  });
}

export function useRevision(id: string | undefined, version: number | undefined) {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: [...projectKey(workspaceId, id), 'revision', version] as const,
    queryFn: () => api.fetchRevision(workspaceId as string, id as string, version as number),
    enabled: workspaceId !== undefined && id !== undefined && version !== undefined,
    retry: false,
  });
}

/** A revision never changes, so its document is fetched once and kept. */
export function useRevisionDocument(id: string | undefined, version: number | undefined) {
  const workspaceId = useActiveWorkspaceId();
  return useQuery({
    queryKey: [...projectKey(workspaceId, id), 'document', version] as const,
    queryFn: () =>
      api.fetchRevisionDocument(workspaceId as string, id as string, version as number),
    enabled: workspaceId !== undefined && id !== undefined && version !== undefined,
    retry: false,
    staleTime: Infinity,
  });
}

export function useDocumentationActions() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  // Prefix match: refreshes the list, the project and its revisions.
  const refresh = () => queryClient.invalidateQueries({ queryKey: documentationKey(workspaceId) });

  return {
    check: useMutation({
      mutationFn: (content: string) => api.checkDocument(workspaceId, content),
    }),
    create: useMutation({
      mutationFn: (input: { name: string; description?: string; content?: string }) =>
        api.createProject(workspaceId, input),
      onSuccess: (created) => {
        queryClient.setQueryData(projectKey(workspaceId, created.id), created);
        return refresh();
      },
    }),
    update: useMutation({
      mutationFn: (v: { id: string; changes: { name?: string; description?: string | null } }) =>
        api.updateProject(workspaceId, v.id, v.changes),
      onSuccess: (saved) => {
        queryClient.setQueryData(projectKey(workspaceId, saved.id), saved);
        return refresh();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.deleteProject(workspaceId, id),
      onSuccess: (_data, id) => {
        queryClient.removeQueries({ queryKey: projectKey(workspaceId, id) });
        return refresh();
      },
    }),
    importRevision: useMutation({
      mutationFn: (v: { id: string; content: string }) =>
        api.importRevision(workspaceId, v.id, v.content),
      onSuccess: refresh,
    }),
  };
}
