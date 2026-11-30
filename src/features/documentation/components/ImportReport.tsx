import type { AnalysisReport, Issue } from '../types';

function IssueList({ title, hint, issues }: { title: string; hint?: string; issues: Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <section aria-label={title}>
      <h4 className="text-sm font-semibold">
        {title} ({issues.length})
      </h4>
      {hint && <p className="field-hint text-xs">{hint}</p>}
      <ul className="mt-1 space-y-1 text-sm">
        {issues.map((issue, index) => (
          <li key={`${issue.path}:${index}`}>
            {/* Text from the document is untrusted: it is only ever shown as plain text. */}
            <span>{issue.message}</span>
            {issue.path !== '' && (
              <code className="ml-2 break-all text-xs text-fg-secondary">{issue.path}</code>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The result of checking a document: what it contains, and everything that needs attention. */
export function ImportReport({ report }: { report: AnalysisReport }) {
  const { accepted } = report;
  return (
    <div className="space-y-3" aria-label="Import report">
      {report.valid ? (
        <p role="status" className="notice notice-info">
          <strong>Valid OpenAPI {report.openapiVersion ?? '3.1'} document</strong>
          {report.title ? `: ${report.title}` : ''}
          {report.apiVersion ? ` (version ${report.apiVersion})` : ''}. Nothing is saved until you
          confirm.
        </p>
      ) : (
        <p role="alert" className="notice notice-danger">
          <strong>This document cannot be imported</strong>: {report.errors.length}{' '}
          {report.errors.length === 1 ? 'problem' : 'problems'} to fix.
        </p>
      )}

      <IssueList title="Errors" issues={report.errors} />
      <IssueList
        title="Warnings"
        hint="These do not stop the import. The document is saved as written."
        issues={report.warnings}
      />
      <IssueList
        title="Kept but not interpreted"
        hint="Saved exactly as written and included in exports, but this app does not use them."
        issues={report.unsupported}
      />
      {report.truncated && (
        <p className="field-hint text-xs">
          Some lists were cut short; fix the first problems and check again.
        </p>
      )}

      {report.valid && (
        <dl
          className="grid max-w-md grid-cols-2 gap-x-4 gap-y-1 text-sm"
          aria-label="What the document contains"
        >
          <dt className="text-fg-secondary">Paths</dt>
          <dd>{accepted.paths}</dd>
          <dt className="text-fg-secondary">Operations</dt>
          <dd>{accepted.operations}</dd>
          <dt className="text-fg-secondary">Schemas</dt>
          <dd>{accepted.schemas}</dd>
          <dt className="text-fg-secondary">Security schemes</dt>
          <dd>{accepted.securitySchemes}</dd>
          <dt className="text-fg-secondary">Tags</dt>
          <dd>{accepted.tags}</dd>
          <dt className="text-fg-secondary">Servers</dt>
          <dd>{accepted.servers}</dd>
        </dl>
      )}
    </div>
  );
}
