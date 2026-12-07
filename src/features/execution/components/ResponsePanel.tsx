import { useEffect, useMemo, useRef, useState } from 'react';
import { useScopedId } from '../../../components/id-scope';
import { Skeleton } from '../../../components/Skeleton';
import { StatusBadge } from '../../../components/StatusBadge';
import { ApiError } from '../../../lib/api-client';
import { nextTab } from '../../../components/tab-keys';
import { formatBytes, formatDuration } from '../../../lib/format';
import { cookiesFromHeaders, type ParsedCookie } from '../cookies';
import { isCancelled } from '../hooks/useSendRequest';
import type { ExecutionResult } from '../types';
import { CodeView } from './CodeView';
import { ExtractionNotice } from './ExtractionNotice';
import { HelpTip } from '../../help';

type Props = {
  sending: boolean;
  error: unknown;
  result: ExecutionResult | undefined;
  onCancel: () => void;
};

/**
 * Shows the outcome of a send. Everything from the other server (body, headers, status text) is
 * untrusted: it is only ever rendered as plain text, never as HTML.
 *
 * The panel can be collapsed to a one-line summary. Collapsing only hides it: the response stays
 * in memory and comes back unchanged when the panel is expanded again.
 */
export function ResponsePanel({ sending, error, result, onCancel }: Props) {
  const sid = useScopedId();
  const [collapsed, setCollapsed] = useState(false);
  const panel = useRef<HTMLElement>(null);

  // On narrow screens the panel sits below the fold, so bring a finished result into view.
  useEffect(() => {
    if (!sending && (result || error)) panel.current?.scrollIntoView?.({ block: 'nearest' });
  }, [sending, result, error]);

  const answered = !sending && !error && result?.outcome === 'response' ? result : undefined;
  const failed = !sending && !error && result?.outcome === 'transport_error';

  return (
    <section ref={panel} aria-label="Response" className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Response</h2>
          <HelpTip topic="responses" />
          {answered && (
            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-fg-secondary">
              HTTP response
            </span>
          )}
          {failed && (
            <span className="rounded-full border border-dashed border-warning bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
              Transport failure
            </span>
          )}
          {collapsed && answered?.response && (
            <span className="flex items-center gap-3 text-sm">
              <StatusBadge
                statusCode={answered.response.statusCode}
                statusText={answered.response.statusText}
              />
              <span className="text-fg-secondary">{formatDuration(answered.durationMs)}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-expanded={!collapsed}
          aria-controls={sid('response-content')}
          className="btn btn-ghost btn-sm"
        >
          {collapsed ? 'Expand response' : 'Collapse response'}
        </button>
      </div>

      <div id={sid('response-content')} hidden={collapsed} className="mt-3">
        {sending ? (
          <div role="status" aria-busy="true" className="space-y-3">
            <div className="flex items-center gap-3 text-fg-secondary">
              <span
                aria-hidden
                className="size-4 animate-spin rounded-full border-2 border-brand-600 border-t-transparent"
              />
              <span>Sending…</span>
              <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">
                Cancel
              </button>
            </div>
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <SendError error={error} />
        ) : result?.outcome === 'response' && result.response ? (
          <ResponseView result={result} response={result.response} />
        ) : result?.outcome === 'transport_error' && result.transportError ? (
          <TransportErrorView result={result} problem={result.transportError} />
        ) : (
          <div className="rounded-md border border-dashed border-line-strong px-4 py-8 text-center">
            <p className="font-medium">No response yet</p>
            <p className="field-hint mt-1">
              Send the request to see the response here: status, time, size, headers and body.
            </p>
            <p className="field-hint mt-1 text-xs">Shortcut: Ctrl+Enter</p>
          </div>
        )}
      </div>
    </section>
  );
}

/** The request never went out (or the app could not reach its own server). */
function SendError({ error }: { error: unknown }) {
  if (isCancelled(error)) {
    return (
      <p role="status" className="notice notice-info">
        Request cancelled.
      </p>
    );
  }
  if (error instanceof ApiError) {
    return (
      <div role="alert" className="notice notice-danger">
        <p className="font-medium">Could not send the request</p>
        <p>{error.message}</p>
        {error.details && error.details.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-sm">
            {error.details.map((detail) => (
              <li key={`${detail.field}:${detail.message}`}>
                {detail.field ? `${detail.field}: ` : ''}
                {detail.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <p role="alert" className="notice notice-danger">
      Could not reach the server. Check your connection and try again.
    </p>
  );
}

/** No answer from the other server: a different thing from an HTTP error status. */
function TransportErrorView({
  result,
  problem,
}: {
  result: ExecutionResult;
  problem: { code: string; message: string };
}) {
  return (
    <div role="alert" className="notice notice-warning">
      <p className="flex items-center gap-2 font-medium">
        <span aria-hidden>⚠</span>No response received
      </p>
      <p>{problem.message}</p>
      <p className="mt-1 text-xs text-fg-secondary">
        Reason: <code>{problem.code}</code> · after {formatDuration(result.durationMs)}
      </p>
      <p className="mt-1 text-xs">
        The other server did not answer, so there is no HTTP status. This is not the same as an
        error response such as 404 or 500.
      </p>
    </div>
  );
}

const RENDER_LIMIT = 500_000; // characters drawn on screen; Copy still copies everything
const PRETTY_LIMIT = 1_000_000; // larger bodies are not parsed, so the page stays responsive

function prettyJson(text: string, contentType: string | null): string | null {
  const looksJson = contentType !== null && /json/i.test(contentType);
  if (!looksJson || text.length > PRETTY_LIMIT) return null;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return null;
  }
}

type ResponseTab = 'body' | 'headers' | 'cookies';
type Response = NonNullable<ExecutionResult['response']>;

/**
 * The Cookies tab was a Proposed extra (docs/design.md section 25). The product owner approved it
 * on 2026-11-28. Set to false to hide it again; the panel and its tests stay in place.
 */
const COOKIES_TAB_APPROVED = true;

const REDACTED = '[REDACTED]';

/**
 * Cookies the response set. The server removes the value of every cookie before the result
 * reaches the browser (see design section 22.1), so only names and attributes are shown here.
 * This tab is a Proposed extra (design section 25).
 */
function CookiesPanel({ cookies }: { cookies: ParsedCookie[] }) {
  if (cookies.length === 0)
    return <p className="field-hint">This response did not set any cookies.</p>;
  return (
    <div className="space-y-2">
      <p className="field-hint text-xs">
        Cookie values are removed by the server and never sent to your browser, because they often
        hold session tokens. The names and attributes are shown.
      </p>
      <table className="w-full text-left text-xs">
        <caption className="sr-only">Cookies set by the response</caption>
        <thead>
          <tr className="text-fg-secondary">
            <th scope="col" className="w-1/4 py-1 pr-3 font-medium">
              Name
            </th>
            <th scope="col" className="w-1/4 py-1 pr-3 font-medium">
              Value
            </th>
            <th scope="col" className="py-1 font-medium">
              Attributes
            </th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {cookies.map((cookie, index) => (
            <tr key={index} className="border-t border-line align-top">
              <td className="break-all py-1 pr-3">{cookie.name}</td>
              <td className="break-all py-1 pr-3">{cookie.value}</td>
              <td className="break-all py-1">
                {cookie.attributes.length === 0
                  ? '–'
                  : cookie.attributes
                      .map((attribute) =>
                        attribute.value === null
                          ? attribute.name
                          : `${attribute.name}=${attribute.value}`,
                      )
                      .join('; ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResponseView({ result, response }: { result: ExecutionResult; response: Response }) {
  const sid = useScopedId();
  const [tab, setTab] = useState<ResponseTab>('body');
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');

  const pretty = useMemo(
    () => (response.bodyText === null ? null : prettyJson(response.bodyText, response.contentType)),
    [response.bodyText, response.contentType],
  );
  const cookies = useMemo(() => cookiesFromHeaders(response.headers), [response.headers]);
  const shown = raw || pretty === null ? (response.bodyText ?? '') : pretty;
  const looksJson = pretty !== null || /json/i.test(response.contentType ?? '');

  // The "Copied" message clears itself.
  useEffect(() => {
    if (copied === 'idle') return;
    const timer = setTimeout(() => setCopied('idle'), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  }

  const tabs: { id: ResponseTab; label: string }[] = [
    { id: 'body', label: 'Body' },
    { id: 'headers', label: `Headers (${response.headers.length})` },
    ...(COOKIES_TAB_APPROVED
      ? [{ id: 'cookies' as const, label: `Cookies (${cookies.length})` }]
      : []),
  ];
  const lineCount = shown === '' ? 0 : shown.split('\n').length;

  return (
    <div className="space-y-3">
      {result.extractions && <ExtractionNotice items={result.extractions} />}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <StatusBadge statusCode={response.statusCode} statusText={response.statusText} />
        <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs text-fg-secondary">
          Time: {formatDuration(result.durationMs)}
        </span>
        <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs text-fg-secondary">
          Size: {formatBytes(response.sizeBytes)}
        </span>
        {response.bodyTruncated && (
          <span className="rounded-md bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
            <span aria-hidden>⚠ </span>Truncated
          </span>
        )}
      </div>

      {result.redirects.length > 0 && (
        <details className="text-sm text-fg-secondary">
          <summary className="cursor-pointer">
            Followed {result.redirects.length}{' '}
            {result.redirects.length === 1 ? 'redirect' : 'redirects'}
          </summary>
          <ol className="mt-1 list-decimal pl-5 font-mono text-xs">
            {result.redirects.map((hop, index) => (
              <li key={index}>
                {hop.statusCode} → {hop.url}
              </li>
            ))}
          </ol>
          <p className="mt-1 font-mono text-xs">Final address: {response.finalUrl}</p>
        </details>
      )}

      <div
        role="tablist"
        aria-label="Response details"
        onKeyDown={(event) => {
          const next = nextTab(
            event.key,
            tabs.map((item) => item.id),
            tab,
          );
          if (!next) return;
          event.preventDefault();
          setTab(next);
          document.getElementById(sid(`response-tab-${next}`))?.focus();
        }}
        className="flex gap-1 border-b border-line"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={sid(`response-tab-${item.id}`)}
            aria-selected={tab === item.id}
            aria-controls={sid(`response-panel-${item.id}`)}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => setTab(item.id)}
            className={`-mb-px rounded-t-md border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === item.id
                ? 'border-brand-600 font-medium text-brand-700'
                : 'border-transparent text-fg-secondary hover:text-brand-700'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={sid(`response-panel-${tab}`)}
        aria-labelledby={sid(`response-tab-${tab}`)}
      >
        {tab === 'body' ? (
          response.bodyIsBinary ? (
            <p className="notice notice-info">
              Binary content ({formatBytes(response.sizeBytes)}) is not shown.
            </p>
          ) : shown === '' ? (
            <p className="field-hint">The response has no body.</p>
          ) : (
            <>
              {response.bodyTruncated && (
                <p role="status" className="notice notice-warning mb-2">
                  The response was larger than the limit, so only the first part is shown.
                </p>
              )}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {pretty !== null && (
                    <span
                      role="group"
                      aria-label="Body format"
                      className="inline-flex overflow-hidden rounded-md border border-line-strong"
                    >
                      <button
                        type="button"
                        aria-pressed={!raw}
                        onClick={() => setRaw(false)}
                        className="px-3 py-1 text-xs font-medium text-fg-secondary transition-colors hover:bg-brand-50 hover:text-brand-700 aria-pressed:bg-brand-50 aria-pressed:text-brand-700"
                      >
                        Pretty
                      </button>
                      <button
                        type="button"
                        aria-pressed={raw}
                        onClick={() => setRaw(true)}
                        className="border-l border-line-strong px-3 py-1 text-xs font-medium text-fg-secondary transition-colors hover:bg-brand-50 hover:text-brand-700 aria-pressed:bg-brand-50 aria-pressed:text-brand-700"
                      >
                        Raw
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void copy()}
                    className="btn btn-secondary btn-sm"
                  >
                    Copy
                  </button>
                  <span role="status" className="text-xs text-fg-secondary">
                    {copied === 'done' ? 'Copied' : copied === 'failed' ? 'Could not copy' : ''}
                  </span>
                </div>
                <span className="text-xs text-fg-muted">
                  {looksJson ? 'JSON' : 'Text'} · {lineCount.toLocaleString()}{' '}
                  {lineCount === 1 ? 'line' : 'lines'}
                </span>
              </div>
              <CodeView
                text={shown.length > RENDER_LIMIT ? shown.slice(0, RENDER_LIMIT) : shown}
                language={looksJson ? 'json' : 'text'}
              />
              {shown.length > RENDER_LIMIT && (
                <p className="field-hint mt-1 text-xs">
                  Showing the first {RENDER_LIMIT.toLocaleString()} characters. Copy copies all of
                  it.
                </p>
              )}
            </>
          )
        ) : tab === 'headers' ? (
          response.headers.length === 0 ? (
            <p className="field-hint">The response has no headers.</p>
          ) : (
            <>
              {response.headers.some((header) => header.value.includes(REDACTED)) && (
                <p className="field-hint mb-2 text-xs">
                  Values of credential headers (such as Set-Cookie) are removed by the server and
                  shown as {REDACTED}.
                </p>
              )}
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Response headers</caption>
                <thead>
                  <tr className="text-fg-secondary">
                    <th scope="col" className="w-1/3 py-1 pr-3 font-medium">
                      Name
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {response.headers.map((header, index) => (
                    <tr key={index} className="border-t border-line align-top">
                      <td className="break-all py-1 pr-3">{header.name}</td>
                      <td className="break-all py-1">{header.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )
        ) : (
          <CookiesPanel cookies={cookies} />
        )}
      </div>
    </div>
  );
}
