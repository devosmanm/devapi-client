import { apiDelete, apiGet, apiPatch, apiPost } from '../../../lib/api-client';
import type { Environment, EnvironmentSummary, Variable } from '../types';

const base = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}/environments`;

export const fetchEnvironments = (workspaceId: string) =>
  apiGet<EnvironmentSummary[]>(base(workspaceId));

export const fetchEnvironment = (workspaceId: string, id: string) =>
  apiGet<Environment>(`${base(workspaceId)}/${id}`);

export const createEnvironment = (workspaceId: string, name: string) =>
  apiPost<Environment>(base(workspaceId), { name, variables: [] });

/** Sends only what changed. `variables`, when present, replaces the whole list. */
export const updateEnvironment = (
  workspaceId: string,
  id: string,
  changes: { name?: string; variables?: Variable[] },
) => apiPatch<Environment>(`${base(workspaceId)}/${id}`, changes);

export const deleteEnvironment = (workspaceId: string, id: string) =>
  apiDelete(`${base(workspaceId)}/${id}`);
