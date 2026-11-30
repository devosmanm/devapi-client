import type { ReactNode } from 'react';
import { MethodBadge } from '../../../../components/MethodBadge';
import { StatusBadge } from '../../../../components/StatusBadge';
import type {
  MediaTypeView,
  OperationDetail,
  OperationSummary,
  ResponseView,
  SecurityView,
} from '../model/view-types';
import { CodeBlock } from './CodeBlock';
import { SafeLink, SafeText } from './SafeText';
import { SchemaDetails, SchemaTree, TABLE, TBODY, TD, TH, THEAD, TR, TypeLine } from './SchemaTree';

type Props = {
  operation: OperationDetail;
  previous: OperationSummary | undefined;
  next: OperationSummary | undefined;
  onOpenOperation: (id: string) => void;
  onOpenSchema: (name: string) => void;
  onOpenAuth: () => void;
};

const SUBHEADING = 'text-xs font-semibold uppercase tracking-wide text-fg-muted';

/**
 * A titled part of the page. `data-toc` makes it appear in the "On this page" list (the page reads
 * these markers from what is shown, so the list always matches the content).
 */
function Section({
  id,
  title,
  label,
  children,
}: {
  id: string;
  title: string;
  /** The accessible name of the section, when it differs from the title. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} data-toc={title} aria-label={label ?? title} className="scroll-mt-4 space-y-4">
      <h2 className="border-b border-line pb-2 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** One endpoint: what it is, how to call it, what it returns and what it needs. */
export function OperationView({
  operation,
  previous,
  next,
  onOpenOperation,
  onOpenSchema,
  onOpenAuth,
}: Props) {
  return (
    <article aria-label={`${operation.method} ${operation.path}`} className="space-y-10">
      <header className="space-y-3">
        <h1 className="flex flex-wrap items-baseline gap-3 text-2xl font-semibold">
          <MethodBadge method={operation.method} className="text-base" />
          <code className="break-all font-mono text-xl">{operation.path}</code>
          {operation.deprecated && (
            <span className="text-sm font-medium text-warning">deprecated</span>
          )}
        </h1>
        {operation.summary && <p className="text-lg font-medium">{operation.summary}</p>}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-secondary">
          {operation.operationId && (
            <span>
              Operation id: <code>{operation.operationId}</code>
            </span>
          )}
          {operation.tags.map((tag) => (
            <span key={tag} className="rounded bg-surface-muted px-1.5 py-0.5">
              {tag}
            </span>
          ))}
        </p>
        <SafeText
          text={operation.description}
          className="max-w-3xl text-[0.9375rem] leading-relaxed"
        />
        {operation.externalDocs && (
          <p className="text-sm">
            More documentation:{' '}
            <SafeLink url={operation.externalDocs.url}>
              {operation.externalDocs.description ?? operation.externalDocs.url}
            </SafeLink>
          </p>
        )}
      </header>

      {operation.servers.length > 0 && (
        <Section id="op-servers" title="Servers" label="Servers for this endpoint">
          <ul className="text-sm">
            {operation.servers.map((server) => (
              <li key={server.url}>
                <code>{server.url}</code>
                {server.description ? ` — ${server.description}` : ''}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="op-auth" title="Authentication">
        <SecurityBlock security={operation.security} onOpenAuth={onOpenAuth} />
      </Section>

      <Section id="op-parameters" title="Parameters">
        {operation.parameters.length === 0 ? (
          <p className="field-hint">This endpoint has no parameters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <caption className="sr-only">Parameters</caption>
              <thead className={THEAD}>
                <tr className="sm:table-row">
                  <th scope="col" className={`${TH} w-[30%]`}>
                    Parameter
                  </th>
                  <th scope="col" className={`${TH} w-[22%]`}>
                    Type
                  </th>
                  <th scope="col" className={TH}>
                    Description
                  </th>
                </tr>
              </thead>
              <tbody className={TBODY}>
                {operation.parameters.map((parameter) => (
                  <tr key={`${parameter.in}:${parameter.name}`} className={TR}>
                    <td className={TD}>
                      <code className="break-all font-mono text-sm font-semibold">
                        {parameter.name}
                      </code>
                      <span className="flex flex-wrap gap-x-2 text-xs">
                        <span className="text-fg-muted">{parameter.in}</span>
                        <span
                          className={
                            parameter.required ? 'font-medium text-danger' : 'text-fg-muted'
                          }
                        >
                          {parameter.required ? 'required' : 'optional'}
                        </span>
                        {parameter.deprecated && <span className="text-warning">deprecated</span>}
                      </span>
                    </td>
                    <td className={TD}>
                      {parameter.schema ? (
                        <TypeLine schema={parameter.schema} onOpenSchema={onOpenSchema} />
                      ) : (
                        <span className="text-fg-muted">–</span>
                      )}
                    </td>
                    <td className={`${TD} space-y-2`}>
                      <SafeText text={parameter.description} className="text-fg-secondary" />
                      {parameter.note && (
                        <p className="notice notice-warning text-sm">{parameter.note}</p>
                      )}
                      {parameter.schema && (
                        <SchemaDetails schema={parameter.schema} onOpenSchema={onOpenSchema} />
                      )}
                      {parameter.examples.map((example, index) => (
                        <CodeBlock key={index} example={example} />
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {operation.requestBody && (
        <Section id="op-body" title="Request body">
          <p className="-mt-2 text-sm">
            <span
              className={
                operation.requestBody.required ? 'font-medium text-danger' : 'text-fg-muted'
              }
            >
              {operation.requestBody.required ? 'required' : 'optional'}
            </span>
          </p>
          <SafeText
            text={operation.requestBody.description}
            className="text-[0.9375rem] leading-relaxed text-fg-secondary"
          />
          {operation.requestBody.note && (
            <p className="notice notice-warning text-sm">{operation.requestBody.note}</p>
          )}
          <MediaTypes content={operation.requestBody.content} onOpenSchema={onOpenSchema} />
        </Section>
      )}

      <Section id="op-responses" title="Responses">
        {operation.responses.length === 0 ? (
          <p className="field-hint">No responses are described.</p>
        ) : (
          <div className="space-y-8">
            {operation.responses.map((response, index) => (
              <ResponseBlock
                key={response.status}
                id={`op-response-${index}`}
                response={response}
                onOpenSchema={onOpenSchema}
              />
            ))}
          </div>
        )}
      </Section>

      <nav
        aria-label="Next and previous endpoint"
        className="flex flex-wrap justify-between gap-3 border-t border-line pt-5 text-sm"
      >
        {previous ? (
          <button
            type="button"
            className="link text-left"
            onClick={() => onOpenOperation(previous.id)}
          >
            ← {previous.method} {previous.path}
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button
            type="button"
            className="link text-right"
            onClick={() => onOpenOperation(next.id)}
          >
            {next.method} {next.path} →
          </button>
        )}
      </nav>
    </article>
  );
}

export function SecurityBlock({
  security,
  onOpenAuth,
}: {
  security: SecurityView;
  onOpenAuth: () => void;
}) {
  if (!security.declared) {
    return (
      <p className="field-hint">No authentication requirements are declared for this endpoint.</p>
    );
  }
  if (security.alternatives.length === 0)
    return <p className="text-sm">No authentication is required.</p>;
  return (
    <div className="space-y-2 text-sm">
      {security.alternatives.length > 1 && (
        <p className="text-fg-secondary">Any one of these is enough:</p>
      )}
      <ul className="space-y-3">
        {security.alternatives.map((alternative, index) => (
          <li key={index} className="border-l-2 border-line pl-3">
            {alternative.schemes.length === 0 ? (
              <p>No authentication (this option is allowed).</p>
            ) : (
              <ul className="space-y-1">
                {alternative.schemes.map((entry) => (
                  <li key={entry.name}>
                    <button type="button" className="link font-medium" onClick={onOpenAuth}>
                      {entry.name}
                    </button>
                    {entry.scheme
                      ? ` — ${entry.scheme.summary}`
                      : ' — not defined in this document'}
                    {entry.scopes.length > 0 && (
                      <span className="block text-xs text-fg-secondary">
                        Scopes:{' '}
                        {entry.scopes.map((scope) => (
                          <code key={scope} className="mr-1 rounded bg-surface-muted px-1 py-0.5">
                            {scope}
                          </code>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** For each content type: the schema (what the data is) and the examples (what it looks like), apart. */
function MediaTypes({
  content,
  onOpenSchema,
}: {
  content: MediaTypeView[];
  onOpenSchema: (name: string) => void;
}) {
  if (content.length === 0) return <p className="field-hint">No content is described.</p>;
  return (
    <div className="space-y-6">
      {content.map((media) => (
        <div key={media.contentType} className="space-y-4">
          <p className="font-mono text-[0.8125rem] font-semibold text-fg-secondary">
            {media.contentType}
          </p>
          {media.schema && (
            <div className="space-y-2">
              <h3 className={SUBHEADING}>Schema</h3>
              <SchemaTree schema={media.schema} onOpenSchema={onOpenSchema} />
            </div>
          )}
          {media.examples.length > 0 && (
            <div className="space-y-3">
              <h3 className={SUBHEADING}>{media.examples.length === 1 ? 'Example' : 'Examples'}</h3>
              {media.examples.map((example, index) => (
                <CodeBlock key={index} example={example} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ResponseBlock({
  id,
  response,
  onOpenSchema,
}: {
  id: string;
  response: ResponseView;
  onOpenSchema: (name: string) => void;
}) {
  const numeric = /^\d{3}$/.test(response.status);
  return (
    <div
      id={id}
      data-toc={response.status}
      data-toc-level="2"
      className="scroll-mt-4 space-y-4 border-t border-line pt-6 first:border-t-0 first:pt-0"
    >
      <div className="flex flex-wrap items-center gap-3">
        {numeric ? (
          // The same coloured badge as the response viewer: the number and the category in words.
          <StatusBadge statusCode={Number(response.status)} />
        ) : (
          <span className="rounded bg-surface-muted px-2 py-0.5 font-mono text-sm font-semibold">
            {response.status}
          </span>
        )}
        <SafeText
          text={response.description}
          className="text-[0.9375rem] font-medium leading-relaxed"
        />
      </div>
      {response.note && <p className="notice notice-warning text-sm">{response.note}</p>}
      {response.headers.length > 0 && (
        <div className="space-y-2">
          <h3 className={SUBHEADING}>Headers</h3>
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <caption className="sr-only">Response headers</caption>
              <thead className={THEAD}>
                <tr className="sm:table-row">
                  <th scope="col" className={`${TH} w-[30%]`}>
                    Header
                  </th>
                  <th scope="col" className={`${TH} w-[22%]`}>
                    Type
                  </th>
                  <th scope="col" className={TH}>
                    Description
                  </th>
                </tr>
              </thead>
              <tbody className={TBODY}>
                {response.headers.map((header) => (
                  <tr key={header.name} className={TR}>
                    <td className={TD}>
                      <code className="break-all font-mono text-sm font-semibold">
                        {header.name}
                      </code>
                      {header.required && (
                        <span className="block text-xs font-medium text-danger">required</span>
                      )}
                    </td>
                    <td className={TD}>
                      {header.schema ? (
                        <TypeLine schema={header.schema} onOpenSchema={onOpenSchema} />
                      ) : (
                        <span className="text-fg-muted">–</span>
                      )}
                    </td>
                    <td className={TD}>
                      <SafeText text={header.description} className="text-fg-secondary" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <MediaTypes content={response.content} onOpenSchema={onOpenSchema} />
    </div>
  );
}
