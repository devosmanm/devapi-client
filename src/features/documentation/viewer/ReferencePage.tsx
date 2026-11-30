import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../../lib/api-client';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useProject, useRevisionDocument } from '../hooks/useDocumentation';
import { OnThisPage, useActiveId, useOutline } from './components/OnThisPage';
import { OperationView } from './components/OperationView';
import { AuthView, OverviewView, SchemaDetail } from './components/OverviewViews';
import { ReferenceNav, type Selection } from './components/ReferenceNav';
import { createSpecView } from './model/spec-view';

const Page = ({ children }: { children: React.ReactNode }) => (
  <main className="flex-1 space-y-4 p-6 lg:p-8">{children}</main>
);

/**
 * The readable reference of one stored revision, built from the stored OpenAPI document. The
 * document is untrusted: it is read into plain data and shown as text only (see the model and the
 * components). There is no "try it": nothing here sends a request to the API being documented.
 */
export function ReferencePage() {
  const { projectId } = useParams();
  const [params, setParams] = useSearchParams();
  const project = useProject(projectId);
  const requested = Number(params.get('version'));
  const version =
    Number.isInteger(requested) && requested > 0 ? requested : project.data?.revisions[0]?.version;
  const document = useRevisionDocument(projectId, version);
  const spec = useMemo(
    () => (document.data !== undefined ? createSpecView(document.data) : undefined),
    [document.data],
  );
  const [query, setQuery] = useState('');

  const selection: Selection = useMemo(() => {
    const view = params.get('view');
    const op = params.get('op');
    const schema = params.get('schema');
    if (view === 'auth') return { kind: 'auth' };
    if (view === 'op' && op) return { kind: 'operation', id: op };
    if (view === 'schema' && schema) return { kind: 'schema', name: schema };
    return { kind: 'overview' };
  }, [params]);

  const select = (next: Selection) => {
    const target = new URLSearchParams();
    if (version !== undefined) target.set('version', String(version));
    if (next.kind === 'auth') target.set('view', 'auth');
    if (next.kind === 'operation') {
      target.set('view', 'op');
      target.set('op', next.id);
    }
    if (next.kind === 'schema') {
      target.set('view', 'schema');
      target.set('schema', next.name);
    }
    setParams(target);
  };

  // After choosing something, put keyboard and screen reader users at the top of the content.
  const content = useRef<HTMLDivElement>(null);
  const selectionKey = JSON.stringify(selection);
  useEffect(() => {
    content.current?.focus({ preventScroll: true });
    content.current?.scrollIntoView?.({ block: 'start' });
  }, [selectionKey]);

  // Three columns from 1280px (list, content, "on this page"), two from 1024px, one below that.
  const wide = useMediaQuery('(min-width: 1024px)');
  const extraWide = useMediaQuery('(min-width: 1280px)');
  const [navOpen, setNavOpen] = useState(false);
  const outline = useOutline(
    content,
    `${version ?? ''}|${selectionKey}|${spec ? 'ready' : 'wait'}`,
  );
  const activeId = useActiveId(outline.map((item) => item.id));
  const showOutline = outline.length >= 2;
  const selectAndClose = (next: Selection) => {
    select(next);
    setNavOpen(false);
  };

  if (project.isPending) {
    return (
      <Page>
        <p role="status" className="text-fg-secondary">
          Loading…
        </p>
      </Page>
    );
  }
  if (project.error) {
    const missing = project.error instanceof ApiError && project.error.status === 404;
    return (
      <Page>
        <div role="alert" className="notice notice-danger">
          <p>{missing ? 'This project no longer exists.' : 'Could not load this project.'}</p>
          <Link to="/documentation" className="link mt-2 inline-block font-medium">
            Back to documentation
          </Link>
        </div>
      </Page>
    );
  }

  const revisions = project.data.revisions;
  if (revisions.length === 0) {
    return (
      <Page>
        <p className="notice notice-info">This project has no document yet. Import one first.</p>
        <Link to={`/documentation/${project.data.id}`} className="link font-medium">
          Back to the project
        </Link>
      </Page>
    );
  }

  return (
    <main className="flex-1 space-y-4 p-6 lg:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <Link to="/documentation" className="link">
            Documentation
          </Link>
          {' / '}
          <Link to={`/documentation/${project.data.id}`} className="link">
            {project.data.name}
          </Link>
          {' / Reference'}
        </p>
        {revisions.length > 1 && (
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="reference-version" className="field-label">
              Revision
            </label>
            <select
              id="reference-version"
              value={version}
              onChange={(e) => setParams(new URLSearchParams({ version: e.target.value }))}
              className="input input-sm w-auto"
            >
              {revisions.map((revision) => (
                <option key={revision.id} value={revision.version}>
                  v{revision.version}
                  {revision.title ? ` — ${revision.title}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {document.isPending ? (
        <p role="status" className="text-fg-secondary">
          Loading the documentation…
        </p>
      ) : document.error ? (
        <div role="alert" className="notice notice-danger">
          <p>
            {document.error instanceof ApiError
              ? document.error.message
              : 'The documentation could not be loaded or read.'}
          </p>
          <button
            type="button"
            className="link mt-2 font-medium"
            onClick={() => void document.refetch()}
          >
            Retry
          </button>
        </div>
      ) : !spec ? (
        <p role="alert" className="notice notice-danger">
          This document cannot be displayed: it is not an OpenAPI object.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[15rem_minmax(0,1fr)_11rem]">
          {wide ? (
            <div className="card max-h-[calc(100vh-7rem)] overflow-y-auto p-3 lg:sticky lg:top-4">
              <ReferenceNav
                spec={spec}
                selection={selection}
                query={query}
                onQuery={setQuery}
                onSelect={select}
              />
            </div>
          ) : (
            // On a small screen the list folds away so the content comes first.
            <div>
              <button
                type="button"
                aria-expanded={navOpen}
                aria-controls="reference-nav-panel"
                onClick={() => setNavOpen((value) => !value)}
                className="btn btn-secondary w-full justify-between"
              >
                Browse endpoints and schemas
                <span aria-hidden>{navOpen ? '▾' : '▸'}</span>
              </button>
              {navOpen && (
                <div
                  id="reference-nav-panel"
                  className="card mt-2 max-h-[60vh] overflow-y-auto p-3"
                >
                  <ReferenceNav
                    spec={spec}
                    selection={selection}
                    query={query}
                    onQuery={setQuery}
                    onSelect={selectAndClose}
                  />
                </div>
              )}
            </div>
          )}
          <div
            ref={content}
            tabIndex={-1}
            aria-label="Documentation content"
            className="card min-w-0 p-5 outline-none sm:p-6 lg:p-8"
          >
            {!extraWide && showOutline && (
              <details className="mb-6 rounded-md bg-surface-subtle px-3 py-2 text-sm">
                <summary className="cursor-pointer font-medium">On this page</summary>
                <div className="mt-2">
                  <OnThisPage items={outline} activeId={activeId} />
                </div>
              </details>
            )}
            {/* A readable line length: the text stays in a column even on a wide screen. */}
            <div className="mx-auto max-w-6xl">
              <Content spec={spec} selection={selection} onSelect={select} />
            </div>
          </div>
          {extraWide && showOutline && (
            <aside
              aria-label="Contents"
              className="sticky top-4 max-h-[calc(100vh-7rem)] overflow-y-auto"
            >
              <OnThisPage items={outline} activeId={activeId} />
            </aside>
          )}
        </div>
      )}
    </main>
  );
}

function Content({
  spec,
  selection,
  onSelect,
}: {
  spec: NonNullable<ReturnType<typeof createSpecView>>;
  selection: Selection;
  onSelect: (selection: Selection) => void;
}) {
  const openSchema = (name: string) => onSelect({ kind: 'schema', name });
  const openAuth = () => onSelect({ kind: 'auth' });

  if (selection.kind === 'auth') return <AuthView schemes={spec.securitySchemes} />;

  if (selection.kind === 'schema') {
    const schema = spec.getSchema(selection.name);
    if (!schema)
      return <NotFound what="schema" onOverview={() => onSelect({ kind: 'overview' })} />;
    return <SchemaDetail name={selection.name} schema={schema} onOpenSchema={openSchema} />;
  }

  if (selection.kind === 'operation') {
    const operation = spec.getOperation(selection.id);
    if (!operation)
      return <NotFound what="endpoint" onOverview={() => onSelect({ kind: 'overview' })} />;
    // Previous and next follow the order of the endpoint's first tag.
    const siblings = spec.tags.find((tag) => tag.name === operation.tags[0])?.operationIds ?? [];
    const index = siblings.indexOf(operation.id);
    const byId = new Map(spec.operations.map((item) => [item.id, item]));
    return (
      <OperationView
        operation={operation}
        previous={index > 0 ? byId.get(siblings[index - 1] as string) : undefined}
        next={
          index >= 0 && index < siblings.length - 1
            ? byId.get(siblings[index + 1] as string)
            : undefined
        }
        onOpenOperation={(id) => onSelect({ kind: 'operation', id })}
        onOpenSchema={openSchema}
        onOpenAuth={openAuth}
      />
    );
  }

  return (
    <OverviewView
      spec={spec}
      onOpenTag={(name) => {
        const first = spec.tags.find((tag) => tag.name === name)?.operationIds[0];
        if (first) onSelect({ kind: 'operation', id: first });
      }}
    />
  );
}

function NotFound({ what, onOverview }: { what: string; onOverview: () => void }) {
  return (
    <div role="alert" className="notice notice-warning">
      <p>This {what} is not in this revision of the document.</p>
      <button type="button" className="link mt-2 font-medium" onClick={onOverview}>
        Back to the overview
      </button>
    </div>
  );
}
