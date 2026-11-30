import { ApiError, apiGet, apiPatch, apiPost, apiPut } from '../../../lib/api-client';
import type { Credentials, CurrentSession, User, Workspace } from '../types';

/** Returns null (not an error) when nobody is signed in. */
export async function fetchCurrentSession(): Promise<CurrentSession | null> {
  try {
    return await apiGet<CurrentSession>('/api/v1/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function registerAccount(credentials: Credentials): Promise<{ user: User }> {
  return apiPost('/api/v1/auth/register', credentials);
}

export function loginAccount(credentials: Credentials): Promise<{ user: User }> {
  return apiPost('/api/v1/auth/login', credentials);
}

/** The server checks the current password and ends the account's other sessions. */
export function changeAccountPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  return apiPut('/api/v1/auth/password', input);
}

export function renameWorkspaceName(workspaceId: string, name: string): Promise<Workspace> {
  return apiPatch<Workspace>(`/api/v1/workspaces/${workspaceId}`, { name });
}

export function logoutAccount(): Promise<void> {
  return apiPost('/api/v1/auth/logout');
}
