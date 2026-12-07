import { Link } from 'react-router-dom';
import { InfoIcon } from '../../../components/icons';
import { MethodBadge } from '../../../components/MethodBadge';
import { formatBytes, formatDuration } from '../../../lib/format';
import type { HistoryEntry } from '../types';
import { Outcome } from './Outcome';

type Props = {
  entry: HistoryEntry;
  deleting: boolean;
  onDetails: () => void;
  onDelete: () => void;
};

const ICON_BUTTON = 'btn btn-ghost btn-sm size-8 px-0 text-fg-muted';

/** The address on its own, when it is what identifies the row. */
const ADDRESS = 'line-clamp-2 break-all font-mono text-xs @min-[900px]:block @min-[900px]:truncate';

/**
 * One past run. The layout follows the width of the page area:
 * - wide (900px and up): one line of fixed columns, so status, time, size and date line up;
 * - narrower: method, address, status, details and delete. The rest is in the details popup;
 * - phone (under 480px): the address moves to its own full-width line, so it stays readable.
 */
export function HistoryRow({ entry, deleting, onDetails, onDelete }: Props) {
  const label = entry.requestName || entry.url;
  const to = entry.savedRequestId ? `/requests/${entry.savedRequestId}` : null;

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-1.5 px-3 py-2.5 text-sm transition-colors hover:bg-surface-subtle @min-[480px]:grid-cols-[3.5rem_minmax(0,1fr)_7rem_auto_auto] @min-[480px]:gap-x-3 @min-[900px]:grid-cols-[5.5rem_minmax(0,1fr)_15rem_4.5rem_4.5rem_10.5rem_auto] @min-[900px]:gap-x-4">
      <MethodBadge method={entry.method} className="col-start-1 row-start-1" />

      {/* A long name or address is cut with "…" (the full text is the tooltip and in details). */}
      <span className="col-span-4 col-start-1 row-start-2 min-w-0 @min-[480px]:col-span-1 @min-[480px]:col-start-2 @min-[480px]:row-start-1">
        {entry.requestName ? (
          <>
            {to ? (
              <Link
                to={to}
                title={label}
                className="link hidden truncate font-medium @min-[900px]:block"
              >
                {label}
              </Link>
            ) : (
              <span title={label} className="hidden truncate font-medium @min-[900px]:block">
                {label}
              </span>
            )}
            <span title={entry.url} className={`${ADDRESS} @min-[900px]:text-fg-secondary`}>
              {entry.url}
            </span>
          </>
        ) : to ? (
          <Link to={to} title={label} className={`link ${ADDRESS} @min-[900px]:text-sm`}>
            {label}
          </Link>
        ) : (
          <span title={label} className={`${ADDRESS} @min-[900px]:text-sm`}>
            {label}
          </span>
        )}
      </span>

      <span className="col-start-2 row-start-1 min-w-0 justify-self-start @min-[480px]:col-start-3 @min-[900px]:col-start-3">
        <Outcome entry={entry} detailClassName="sr-only @min-[900px]:not-sr-only" />
      </span>
      <span className="hidden text-right tabular-nums text-fg-secondary @min-[900px]:col-start-4 @min-[900px]:row-start-1 @min-[900px]:block">
        {formatDuration(entry.durationMs)}
      </span>
      <span className="hidden text-right tabular-nums text-fg-secondary @min-[900px]:col-start-5 @min-[900px]:row-start-1 @min-[900px]:block">
        {entry.responseBytes !== null ? formatBytes(entry.responseBytes) : '–'}
      </span>
      <time
        dateTime={entry.createdAt}
        className="hidden tabular-nums text-fg-secondary @min-[900px]:col-start-6 @min-[900px]:row-start-1 @min-[900px]:block"
      >
        {new Date(entry.createdAt).toLocaleString()}
      </time>

      <button
        type="button"
        onClick={onDetails}
        aria-label={`Details of history entry: ${entry.method} ${label}`}
        aria-haspopup="dialog"
        title="Details"
        className={`${ICON_BUTTON} col-start-3 row-start-1 hover:text-brand-700 @min-[480px]:col-start-4 @min-[900px]:hidden`}
      >
        <InfoIcon className="size-5" />
      </button>
      <button
        type="button"
        disabled={deleting}
        onClick={onDelete}
        aria-label={`Delete history entry: ${entry.method} ${label}`}
        title="Delete this entry"
        className={`${ICON_BUTTON} col-start-4 row-start-1 hover:bg-danger-soft hover:text-danger @min-[480px]:col-start-5 @min-[900px]:col-start-7`}
      >
        <span aria-hidden>✕</span>
      </button>
    </li>
  );
}
