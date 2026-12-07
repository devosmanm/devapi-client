import { apiPost } from '../../../lib/api-client';
import type { RequestFormValues } from '../../requests/types';
import type { ExecutionResult } from '../types';

/** Sends a saved request exactly as it is stored (the collection runner). */
export const sendSavedRequest = (
  workspaceId: string,
  requestId: string,
  environmentId: string | undefined,
  signal: AbortSignal,
) =>
  apiPost<ExecutionResult>(
    `/api/v1/workspaces/${workspaceId}/executions`,
    { requestId, ...(environmentId !== undefined ? { environmentId } : {}) },
    signal,
  );

/**
 * Sends what is in the editor right now, saved or not. `requestId` names the saved request it
 * came from, so rows that show a stored credential (mask + secretId) can be filled in by the
 * server. Only these four things are sent: nothing here can change how the server connects.
 */
export const sendRequest = (
  workspaceId: string,
  input: { values: RequestFormValues; requestId?: string; environmentId?: string },
  signal: AbortSignal,
) =>
  apiPost<ExecutionResult>(
    `/api/v1/workspaces/${workspaceId}/executions`,
    {
      request: {
        method: input.values.method,
        urlTemplate: input.values.urlTemplate,
        config: input.values.config,
      },
      ...(input.requestId !== undefined ? { requestId: input.requestId } : {}),
      // Only a selector: the server checks the environment belongs to this workspace.
      ...(input.environmentId !== undefined ? { environmentId: input.environmentId } : {}),
    },
    signal,
  );
