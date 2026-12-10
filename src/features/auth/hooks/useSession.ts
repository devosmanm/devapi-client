import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  changeAccountPassword,
  fetchCurrentSession,
  loginAccount,
  logoutAccount,
  registerAccount,
  renameWorkspaceName,
} from '../api/auth.api';
import type { Credentials, SignInResult } from '../types';

export const sessionQueryKey = ['auth', 'me'] as const;

/** `refetchInterval` is for a page that waits for something to change elsewhere. */
export function useSession(options: { refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: sessionQueryKey,
    queryFn: fetchCurrentSession,
    staleTime: 60_000,
    ...(options.refetchInterval ? { refetchInterval: options.refetchInterval } : {}),
  });
}

/** Login and registration share the same follow-up: load the session, then go to the app. */
export function useSignIn(mode: 'login' | 'register') {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (credentials: Credentials): Promise<SignInResult> =>
      mode === 'login' ? loginAccount(credentials) : registerAccount(credentials),
    onSuccess: async (result) => {
      // With two-step sign-in there is no session yet: the form asks for the code.
      if ('twoFactorRequired' in result) return;
      await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      void navigate('/dashboard', { replace: true });
    },
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: changeAccountPassword });
}

/** After a rename the session is read again, so the new name shows in the sidebar and everywhere. */
export function useRenameWorkspace(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => renameWorkspaceName(workspaceId, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: logoutAccount,
    onSettled: () => {
      // Drop everything cached for the previous user before showing the login screen.
      queryClient.clear();
      queryClient.setQueryData(sessionQueryKey, null);
      void navigate('/login', { replace: true });
    },
  });
}
