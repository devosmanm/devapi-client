import type { SchemaView, SecuritySchemeView, SpecView } from '../model/view-types';
import { SafeLink, SafeText } from './SafeText';
import { SchemaTree } from './SchemaTree';

/** The front page of the reference: what the API is, where it lives, who to ask. */
export function OverviewView({
  spec,
  onOpenTag,
}: {
  spec: SpecView;
  onOpenTag: (name: string) => void;
}) {
  const { info } = spec;
  return (
    <div className="space-y-10">
      <header className="space-y-3">
        <h1 className="flex flex-wrap items-baseline gap-3 text-2xl font-semibold">
          {info.title}
          {info.version && (
            <span className="rounded bg-brand-100 px-2 py-0.5 text-sm font-medium text-brand-800">
              version {info.version}
            </span>
          )}
        </h1>
        {spec.openapiVersion && (
          <p className="text-xs text-fg-secondary">OpenAPI {spec.openapiVersion}</p>
        )}
        {info.summary && <p className="text-lg">{info.summary}</p>}
        <SafeText text={info.description} className="max-w-3xl text-[0.9375rem] leading-relaxed" />
      </header>

      {spec.notes.length > 0 && (
        <section
          aria-label="Notes about this document"
          className="notice notice-warning space-y-1 text-sm"
        >
          <p className="font-medium">Parts of this document are not shown</p>
          <ul className="list-disc pl-5">
            {spec.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}

      {spec.servers.length > 0 && (
        <section
          id="overview-servers"
          data-toc="Servers"
          aria-label="Servers"
          className="scroll-mt-4 space-y-3"
        >
          <h2 className="border-b border-line pb-2 text-lg font-semibold">Servers</h2>
          <ul className="text-sm">
            {spec.servers.map((server) => (
              <li key={server.url}>
                <code>{server.url}</code>
                {server.description ? ` — ${server.description}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(info.contact || info.license || info.termsOfService || spec.externalDocs) && (
        <section
          id="overview-about"
          data-toc="About"
          aria-label="About"
          className="scroll-mt-4 space-y-2 text-sm"
        >
          <h2 className="border-b border-line pb-2 text-lg font-semibold">About</h2>
          {info.contact && (
            <p>
              Contact: {info.contact.name ?? ''}{' '}
              {info.contact.email ? <span>({info.contact.email}) </span> : null}
              <SafeLink url={info.contact.url} />
            </p>
          )}
          {info.license && (
            <p>
              License:{' '}
              <SafeLink url={info.license.url}>{info.license.name ?? info.license.url}</SafeLink>
              {!info.license.url && info.license.name}
            </p>
          )}
          {info.termsOfService && (
            <p>
              Terms of service: <SafeLink url={info.termsOfService} />
            </p>
          )}
          {spec.externalDocs && (
            <p>
              More documentation:{' '}
              <SafeLink url={spec.externalDocs.url}>
                {spec.externalDocs.description ?? spec.externalDocs.url}
              </SafeLink>
            </p>
          )}
        </section>
      )}

      <section
        id="overview-endpoints"
        data-toc="Endpoints"
        aria-label="Endpoints by tag"
        className="scroll-mt-4 space-y-3"
      >
        <h2 className="border-b border-line pb-2 text-lg font-semibold">
          Endpoints ({spec.operations.length})
        </h2>
        {spec.tags.length === 0 ? (
          <p className="field-hint">This document has no endpoints.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {spec.tags.map((tag) => (
              <li key={tag.name} className="space-y-1 py-3 text-sm">
                <button
                  type="button"
                  className="link font-medium"
                  onClick={() => onOpenTag(tag.name)}
                >
                  {tag.name}
                </button>
                <span className="ml-2 text-xs text-fg-secondary">
                  {tag.operationIds.length}{' '}
                  {tag.operationIds.length === 1 ? 'endpoint' : 'endpoints'}
                </span>
                <SafeText text={tag.description} className="text-fg-secondary" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** How the API is secured: every scheme the document defines. */
export function AuthView({ schemes }: { schemes: SecuritySchemeView[] }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Authentication</h1>
      {schemes.length === 0 ? (
        <p className="field-hint">This document defines no security schemes.</p>
      ) : (
        <ul className="space-y-6">
          {schemes.map((scheme, index) => (
            <li
              key={scheme.name}
              id={`auth-${index}`}
              data-toc={scheme.name}
              className="scroll-mt-4 space-y-1 border-t border-line pt-4 text-sm"
            >
              <h2 className="font-mono text-base font-semibold">{scheme.name}</h2>
              <p>{scheme.summary}</p>
              <SafeText text={scheme.description} className="text-fg-secondary" />
              {scheme.details.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-fg-secondary">
                  {scheme.details.map((detail, index) => (
                    <li key={index} className="break-all">
                      {detail}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One named schema. */
export function SchemaDetail({
  name,
  schema,
  onOpenSchema,
}: {
  name: string;
  schema: SchemaView;
  onOpenSchema: (name: string) => void;
}) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Schema <code className="font-mono">{name}</code>
      </h1>
      <SchemaTree schema={schema} onOpenSchema={onOpenSchema} />
    </div>
  );
}
