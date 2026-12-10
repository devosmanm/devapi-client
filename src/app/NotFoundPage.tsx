import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="mx-auto mt-16 max-w-sm p-6">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-fg-secondary">That page does not exist.</p>
      <Link to="/dashboard" className="link mt-4 inline-block">
        Go to the dashboard
      </Link>
    </main>
  );
}
