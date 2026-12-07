import { StatusBadge } from '../../../components/StatusBadge';
import type { HistoryEntry } from '../types';

/**
 * What a past run produced. An HTTP answer (even a 404 or 500) shows its status code. A run that
 * got no answer says "No response" in words, so it never looks like an HTTP status.
 */
export function Outcome({
  entry,
  detailClassName = '',
}: {
  entry: HistoryEntry;
  /** Extra classes for the words beside the badge (the status category or the error code). */
  detailClassName?: string;
}) {
  if (entry.outcome === 'response' && entry.statusCode !== null) {
    return <StatusBadge statusCode={entry.statusCode} categoryClassName={detailClassName} />;
  }
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="rounded-md border border-dashed border-warning bg-warning-soft px-2 py-0.5 text-sm font-semibold text-warning">
        No response
      </span>
      {entry.errorCode && (
        <code className={`text-xs text-fg-secondary ${detailClassName}`.trim()}>
          {entry.errorCode}
        </code>
      )}
    </span>
  );
}
