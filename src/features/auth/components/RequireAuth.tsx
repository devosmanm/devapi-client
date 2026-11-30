import { Navigate, Outlet } from 'react-router-dom';
import { useSession } from '../hooks/useSession';

/** Renders child routes only for a signed-in user. The server still enforces access on every call. */
export function RequireAuth() {
  const { data, isPending, isError, refetch } = useSession();

  if (isPending)
    return (
      <p role="status" className="p-8 text-fg-secondary">
        Loading…
      </p>
    );

  if (isError) {
    return (
      <div role="alert" className="notice notice-danger m-8">
        <p>Could not reach the server.</p>
        <button type="button" className="link mt-2 font-medium" onClick={() => void refetch()}>
          Retry
        </button>
      </div>
    );
  }

  return data ? <Outlet /> : <Navigate to="/login" replace />;
}

/** Keeps signed-in users away from the login and register pages. */
export function RedirectIfSignedIn() {
  const { data, isPending } = useSession();
  if (isPending)
    return (
      <p role="status" className="p-8 text-fg-secondary">
        Loading…
      </p>
    );
  return data ? <Navigate to="/" replace /> : <Outlet />;
}
