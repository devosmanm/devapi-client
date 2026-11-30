import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet } from '../lib/api-client';

/**
 * Whether the app can reach its server, and whether the server can reach its database
 * (`/health/ready`). Checked every 30 seconds and when the window regains focus. A problem is
 * written in words, with an icon, so it is never shown by color alone.
 */
export function ConnectionStatus() {
  const health = useQuery({
    queryKey: ['health', 'ready'],
    queryFn: () => apiGet<{ status: string }>('/api/v1/health/ready'),
    refetchInterval: 30_000,
    retry: false,
  });

  const problem = health.isError
    ? health.error instanceof ApiError && health.error.status === 503
      ? 'API reachable, database unavailable'
      : 'Cannot reach the API'
    : null;

  return (
    <span role="status" className="flex items-center gap-2">
      {health.isPending ? (
        <span className="text-fg-muted">Checking connection…</span>
      ) : problem ? (
        <>
          <span aria-hidden className="text-warning">
            ⚠
          </span>
          <span className="font-medium text-warning">{problem}</span>
          <button
            type="button"
            onClick={() => void health.refetch()}
            className="link"
            disabled={health.isFetching}
          >
            Check again
          </button>
        </>
      ) : (
        <>
          <span aria-hidden className="size-2 rounded-full bg-success" />
          <span className="text-fg-secondary">Connected to API</span>
        </>
      )}
    </span>
  );
}
