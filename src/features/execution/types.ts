// What POST /executions returns. "response" means the other server answered (any status, even
// 404 or 500). "transport_error" means no answer could be obtained (blocked, DNS, timeout...).
export type ExecutionResult = {
  outcome: 'response' | 'transport_error';
  durationMs: number;
  redirects: { statusCode: number; url: string }[];
  response?: {
    statusCode: number;
    statusText: string;
    headers: { name: string; value: string }[];
    contentType: string | null;
    /** Text of the body. Null when the content is binary. Always shown as plain text, never as HTML. */
    bodyText: string | null;
    bodyIsBinary: boolean;
    bodyTruncated: boolean;
    sizeBytes: number;
    finalUrl: string;
  };
  transportError?: { code: string; message: string };
  /** What happened to each "save a value from the response" row. Never holds a value. */
  extractions?: Extraction[];
};

export type ExtractionStatus =
  'saved' | 'not_found' | 'not_simple' | 'too_long' | 'no_environment' | 'limit' | 'failed';

export type Extraction = { variable: string; secret: boolean; status: ExtractionStatus };
