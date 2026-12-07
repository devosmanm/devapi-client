import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MethodBadge } from '../../../components/MethodBadge';
import { ModalDialog } from '../../../components/ModalDialog';
import { formatBytes, formatDuration } from '../../../lib/format';
import type { HistoryEntry } from '../types';
import { Outcome } from './Outcome';

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="shrink-0 text-fg-secondary">{term}</dt>
      <dd className="min-w-0 text-right tabular-nums">{children}</dd>
    </div>
  );
}

/** Everything history knows about one run, for rows too narrow to show it. */
export function HistoryDetails({ entry, onClose }: { entry: HistoryEntry; onClose: () => void }) {
  return (
    <ModalDialog label="Request details" role="dialog" onDismiss={onClose}>
      <h2 className="text-lg font-semibold">Request details</h2>
      <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto">
        <div className="flex items-center gap-3">
          <MethodBadge method={entry.method} />
          <p className="min-w-0 break-words font-medium">
            {entry.requestName || 'Unsaved request'}
          </p>
        </div>
        <p className="break-all rounded-md border border-line bg-surface-subtle p-2 font-mono text-xs">
          {entry.url}
        </p>
        <dl className="divide-y divide-line text-sm">
          <Fact term="Result">
            <Outcome entry={entry} detailClassName="break-all whitespace-normal" />
          </Fact>
          <Fact term="Time taken">{formatDuration(entry.durationMs)}</Fact>
          <Fact term="Response size">
            {entry.responseBytes !== null ? formatBytes(entry.responseBytes) : 'No response'}
            {entry.bodyTruncated && ' (cut short at the size limit)'}
          </Fact>
          <Fact term="Redirects">{entry.redirectCount}</Fact>
          <Fact term="Sent">
            <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
          </Fact>
        </dl>
        <p className="field-hint text-xs">History never keeps headers, bodies or query strings.</p>
      </div>
      {entry.savedRequestId && (
        <div className="mt-4 flex justify-end">
          <Link
            to={`/requests/${entry.savedRequestId}`}
            onClick={onClose}
            className="btn btn-primary"
          >
            Open request
          </Link>
        </div>
      )}
    </ModalDialog>
  );
}
