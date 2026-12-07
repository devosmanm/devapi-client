import { ApiError, apiGet, apiPatch, apiPost, apiPut } from '../../../lib/api-client';
import type { Credentials, CurrentSession, SignInResult, User, Workspace } from '../types';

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

export function loginAccount(credentials: Credentials): Promise<SignInResult> {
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

/** Answers the same whether or not an account exists for the address. */
export const requestPasswordReset = (email: string): Promise<void> =>
  apiPost('/api/v1/auth/password-reset/request', { email });

export const resetPassword = (input: { token: string; password: string }): Promise<void> =>
  apiPost('/api/v1/auth/password-reset/confirm', input);

export const requestEmailConfirmation = (): Promise<void> =>
  apiPost('/api/v1/auth/email-confirmation/request');

export const confirmEmail = (token: string): Promise<void> =>
  apiPost('/api/v1/auth/email-confirmation/confirm', { token });

/** Permanent: the server asks for the password and the word DELETE. */
export const deleteAccount = (input: { password: string; confirmation: string }): Promise<void> =>
  apiPost('/api/v1/auth/account/delete', input);

// ---- Two-step sign-in ------------------------------------------------------------------------

export const completeSignIn = (input: { challenge: string; code: string }) =>
  apiPost<{ user: User }>('/api/v1/auth/login/code', input);

export const resendSignInCode = (challenge: string): Promise<void> =>
  apiPost('/api/v1/auth/login/code/resend', { challenge });

export const fetchTwoStep = () =>
  apiGet<{ enabled: boolean; recoveryCodesLeft: number }>('/api/v1/auth/two-step');

export const startTwoStep = (password: string) =>
  apiPost<{ challenge: string }>('/api/v1/auth/two-step/start', { password });

export const enableTwoStep = (input: { challenge: string; code: string }) =>
  apiPost<{ recoveryCodes: string[] }>('/api/v1/auth/two-step/enable', input);

export const disableTwoStep = (password: string): Promise<void> =>
  apiPost('/api/v1/auth/two-step/disable', { password });

export const renewRecoveryCodes = (password: string) =>
  apiPost<{ recoveryCodes: string[] }>('/api/v1/auth/two-step/recovery-codes', { password });

export function logoutAccount(): Promise<void> {
  return apiPost('/api/v1/auth/logout');
}
