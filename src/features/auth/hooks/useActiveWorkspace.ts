import { useSession } from './useSession';

/**
 * The MVP has one personal workspace per user, so the active workspace is the first one.
 * The server still checks membership on every request; this only chooses which to ask for.
 */
export function useActiveWorkspaceId(): string | undefined {
  const { data } = useSession();
  return data?.workspaces[0]?.id;
}
