// One past run. Only these fields exist: headers, bodies and query strings are never stored.
export type HistoryEntry = {
  id: string;
  savedRequestId: string | null;
  requestName: string;
  method: string;
  /** Address without the query string. */
  url: string;
  outcome: 'response' | 'transport_error';
  statusCode: number | null;
  durationMs: number;
  responseBytes: number | null;
  bodyTruncated: boolean;
  errorCode: string | null;
  redirectCount: number;
  createdAt: string;
};

export type HistoryPage = { items: HistoryEntry[]; nextCursor: string | null };
