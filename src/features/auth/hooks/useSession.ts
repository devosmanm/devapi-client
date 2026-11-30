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
import type { Credentials } from '../types';

export const sessionQueryKey = ['auth', 'me'] as const;

export function useSession() {
  return useQuery({ queryKey: sessionQueryKey, queryFn: fetchCurrentSession, staleTime: 60_000 });
}

/** Login and registration share the same follow-up: load the session, then go to the app. */
export function useSignIn(mode: 'login' | 'register') {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (credentials: Credentials) =>
      mode === 'login' ? loginAccount(credentials) : registerAccount(credentials),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      void navigate('/', { replace: true });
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
