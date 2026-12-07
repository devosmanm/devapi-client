import { apiGet, apiPost, apiPut } from '../../../lib/api-client';
import type { AssertionDto, AssertionInput, TestRun } from '../types';

const base = (workspaceId: string, requestId: string) =>
  `/api/v1/workspaces/${workspaceId}/requests/${requestId}`;

export const fetchAssertions = (workspaceId: string, requestId: string) =>
  apiGet<AssertionDto[]>(`${base(workspaceId, requestId)}/assertions`);

/** Replaces the whole list: an assertion that is not sent is deleted. */
export const saveAssertions = (
  workspaceId: string,
  requestId: string,
  assertions: AssertionInput[],
) => apiPut<AssertionDto[]>(`${base(workspaceId, requestId)}/assertions`, { assertions });

/** Sends the SAVED request and checks the response against its saved assertions. */
export const runTest = (
  workspaceId: string,
  requestId: string,
  environmentId?: string,
  signal?: AbortSignal,
) =>
  apiPost<TestRun>(
    `${base(workspaceId, requestId)}/test`,
    { ...(environmentId !== undefined ? { environmentId } : {}) },
    signal,
  );
