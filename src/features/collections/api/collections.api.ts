import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../../../lib/api-client';
import type { CollectionNode, PostmanImportResult } from '../types';

const base = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}`;

export const fetchCollectionTree = (workspaceId: string) =>
  apiGet<CollectionNode[]>(`${base(workspaceId)}/collections`);

export const createCollection = (workspaceId: string, name: string) =>
  apiPost(`${base(workspaceId)}/collections`, { name });

/** The server reads the file, creates the collection and says what could not be carried over. */
export const importPostmanCollection = (workspaceId: string, collection: object) =>
  apiPost<PostmanImportResult>(`${base(workspaceId)}/imports/postman`, { collection });

export const renameCollection = (workspaceId: string, collectionId: string, name: string) =>
  apiPatch(`${base(workspaceId)}/collections/${collectionId}`, { name });

export const deleteCollection = (workspaceId: string, collectionId: string) =>
  apiDelete(`${base(workspaceId)}/collections/${collectionId}`);

export const createFolder = (
  workspaceId: string,
  collectionId: string,
  name: string,
  parentFolderId: string | null,
) => apiPost(`${base(workspaceId)}/collections/${collectionId}/folders`, { name, parentFolderId });

export const renameFolder = (workspaceId: string, folderId: string, name: string) =>
  apiPatch(`${base(workspaceId)}/folders/${folderId}`, { name });

export const deleteFolder = (workspaceId: string, folderId: string) =>
  apiDelete(`${base(workspaceId)}/folders/${folderId}`);

/** Sets the order of ALL the folders in one place in one step (the list must be exactly those folders). */
export const setFolderOrder = (
  workspaceId: string,
  input: { collectionId: string; parentFolderId: string | null; ids: string[] },
) => apiPut<{ data: { ids: string[] } }>(`${base(workspaceId)}/folders/order`, input);

/** Move a folder (a new parent, or null for the collection root) and/or set its position. */
export const updateFolder = (
  workspaceId: string,
  folderId: string,
  changes: { parentFolderId?: string | null; sortOrder?: number },
) => apiPatch(`${base(workspaceId)}/folders/${folderId}`, changes);
