import { apiDelete, apiGet } from '../../../lib/api-client';
import type { HistoryPage } from '../types';

const base = (workspaceId: string) => `/api/v1/workspaces/${workspaceId}/history`;

export const PAGE_SIZE = 50;

export const fetchHistory = (workspaceId: string, cursor: string | undefined) =>
  apiGet<HistoryPage>(
    `${base(workspaceId)}?limit=${PAGE_SIZE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
  );

export const deleteHistoryEntry = (workspaceId: string, id: string) =>
  apiDelete(`${base(workspaceId)}/${id}`);

export const clearHistory = (workspaceId: string) => apiDelete(base(workspaceId));
