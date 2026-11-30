import { ApiError } from '../lib/api-client';

/**
 * Why a screen could not load, in words that say what to do next.
 * - 403 / 404: access is refused or the thing is gone. Retrying will not help, and the message
 *   reveals nothing about the resource.
 * - anything else (network, server): retrying is safe, so a Retry button is offered.
 */
export function LoadError({
  error,
  what,
  onRetry,
}: {
  error: unknown;
  /** What was being loaded, for example "the history". */
  what: string;
  onRetry: () => void;
}) {
  const refused = error instanceof ApiError && (error.status === 403 || error.status === 404);
  return (
    <div role="alert" className="notice notice-danger">
      {refused ? (
        <>
          <p className="font-medium">You do not have access to {what}.</p>
          <p className="text-sm">
            It may have been removed, or you may not be a member of this workspace.
          </p>
        </>
      ) : (
        <>
          <p>Could not load {what}.</p>
          <button type="button" className="link mt-1 font-medium" onClick={onRetry}>
            Retry
          </button>
        </>
      )}
    </div>
  );
}
