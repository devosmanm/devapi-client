import { statusCategory, type StatusCategory } from '../lib/format';

const STYLES: Record<StatusCategory, string> = {
  Informational: 'bg-info-soft text-info',
  Success: 'bg-success-soft text-success',
  Redirect: 'bg-info-soft text-info',
  'Client error': 'bg-warning-soft text-warning',
  'Server error': 'bg-danger-soft text-danger',
};

/**
 * An HTTP status. The number and a word say what it means, so colour is never the only signal.
 * A 404 or 500 is a normal answer from the other server, not a failure of this app.
 */
export function StatusBadge({
  statusCode,
  statusText,
}: {
  statusCode: number;
  statusText?: string;
}) {
  const category = statusCategory(statusCode);
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`rounded-md px-2 py-0.5 font-mono text-sm font-semibold ${STYLES[category]}`}
      >
        {statusCode}
        {statusText ? ` ${statusText}` : ''}
      </span>
      <span className="text-xs text-fg-secondary">{category}</span>
    </span>
  );
}
