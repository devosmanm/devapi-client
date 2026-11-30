import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../../../lib/api-client';
import type { RequestFormValues, SavedRequest } from '../types';

const base = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}/requests`;

const descriptionForServer = (text: string) => (text.trim() === '' ? null : text);

export const fetchRequest = (workspaceId: string, requestId: string) =>
  apiGet<SavedRequest>(`${base(workspaceId)}/${requestId}`);

export const createRequest = (
  workspaceId: string,
  target: { collectionId: string; folderId: string | null },
  values: RequestFormValues,
) =>
  apiPost<SavedRequest>(base(workspaceId), {
    ...target,
    name: values.name,
    method: values.method,
    urlTemplate: values.urlTemplate,
    description: descriptionForServer(values.description),
    config: values.config,
  });

/** Sends only the fields that changed, so unrelated saved settings are never overwritten. */
export const updateRequest = (
  workspaceId: string,
  requestId: string,
  changes: Partial<RequestFormValues>,
) =>
  apiPatch<SavedRequest>(`${base(workspaceId)}/${requestId}`, {
    ...changes,
    ...(changes.description !== undefined
      ? { description: descriptionForServer(changes.description) }
      : {}),
  });

export const deleteRequest = (workspaceId: string, requestId: string) =>
  apiDelete(`${base(workspaceId)}/${requestId}`);

export const duplicateRequest = (workspaceId: string, requestId: string) =>
  apiPost<SavedRequest>(`${base(workspaceId)}/${requestId}/duplicate`);

/** Sets the order of ALL the requests in one place in one step (the list must be exactly those requests). */
export const setRequestOrder = (
  workspaceId: string,
  input: { collectionId: string; folderId: string | null; ids: string[] },
) => apiPut<{ data: { ids: string[] } }>(`${base(workspaceId)}/order`, input);

/** Move a request to a collection and folder (null = the collection root), or set its position. */
export const relocateRequest = (
  workspaceId: string,
  requestId: string,
  changes: { collectionId?: string; folderId?: string | null; sortOrder?: number },
) => apiPatch<SavedRequest>(`${base(workspaceId)}/${requestId}`, changes);
