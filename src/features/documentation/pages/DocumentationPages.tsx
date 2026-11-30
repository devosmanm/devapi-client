import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../lib/api-client';
import { formatBytes } from '../../../lib/format';
import { useActiveWorkspaceId } from '../../auth';
import { exportUrl } from '../api/documentation.api';
import { ImportPanel } from '../components/ImportPanel';
import {
  useDocumentationActions,
  useProject,
  useProjects,
  useRevision,
} from '../hooks/useDocumentation';
import type { Project } from '../types';
import { MethodBadge } from '../../../components/MethodBadge';

const Main = ({ children }: { children: React.ReactNode }) => (
  <main className="flex-1 space-y-4 p-6 lg:p-8">{children}</main>
);

const when = (iso: string) => new Date(iso).toLocaleString();

/** All documentation projects, with a form to start a new one (optionally from a document). */
export function DocumentationPage() {
  const list = useProjects();
  const { create } = useDocumentationActions();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const trimmed = name.trim();

  const open = (project: Project) => void navigate(`/documentation/${project.id}`);
  const createEmpty = (event: FormEvent) => {
    event.preventDefault();
    if (trimmed !== '') create.mutate({ name: trimmed }, { onSuccess: open });
  };

  return (
    <Main>
      <h1 className="text-2xl font-semibold">API documentation</h1>
      <p className="field-hint">
        A documentation project keeps your OpenAPI 3.1 documents as numbered revisions. Import one
        from a file or by pasting it, and export any revision as JSON or YAML.
      </p>

      <section className="card space-y-4 p-4" aria-label="New project">
        <h2 className="text-base font-semibold">New project</h2>
        <form onSubmit={createEmpty} className="flex flex-wrap items-end gap-3" noValidate>
          <div>
            <label htmlFor="doc-name" className="field-label">
              Project name
            </label>
            <input
              id="doc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              className="input mt-1"
              placeholder="Pets API"
            />
          </div>
          <button
            type="submit"
            disabled={trimmed === '' || create.isPending}
            className="btn btn-secondary"
          >
            Create empty project
          </button>
        </form>
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            …or create it from a document
          </summary>
          <div className="mt-3">
            <ImportPanel
              idPrefix="new"
              confirmLabel="Create project with this document"
              confirming={create.isPending}
              blockedReason={trimmed === '' ? 'Enter a project name first.' : null}
              saveError={create.error}
              onConfirm={(content) =>
                create.mutate({ name: trimmed, content }, { onSuccess: open })
              }
            />
          </div>
        </details>
        {create.error && !(create.error instanceof ApiError && create.error.status === 422) && (
          <p role="alert" className="notice notice-danger">
            {create.error instanceof ApiError
              ? create.error.message
              : 'Could not create the project.'}
          </p>
        )}
      </section>

      {list.isPending ? (
        <p role="status" className="text-fg-secondary">
          Loading projects…
        </p>
      ) : list.error ? (
        <div role="alert" className="notice notice-danger">
          <p>Could not load your projects.</p>
          <button
            type="button"
            className="link mt-2 font-medium"
            onClick={() => void list.refetch()}
          >
            Retry
          </button>
        </div>
      ) : list.data.length === 0 ? (
        <p className="card p-6 text-fg-secondary">No documentation projects yet.</p>
      ) : (
        <ul className="card divide-y divide-line">
          {list.data.map((project) => (
            <li
              key={project.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
            >
              <span>
                <Link to={`/documentation/${project.id}`} className="link font-medium">
                  {project.name}
                </Link>
                {project.latest && (
                  <span className="block text-xs text-fg-secondary">
                    {project.latest.title} · OpenAPI {project.latest.openapiVersion}
                  </span>
                )}
              </span>
              <span className="text-fg-secondary">
                {project.revisionCount} {project.revisionCount === 1 ? 'revision' : 'revisions'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Main>
  );
}

/** One project from the URL. */
export function DocumentationProjectPage() {
  const { projectId } = useParams();
  const { data, isPending, error, refetch } = useProject(projectId);

  if (isPending) {
    return (
      <Main>
        <p role="status" className="text-fg-secondary">
          Loading project…
        </p>
      </Main>
    );
  }
  if (error) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <Main>
        <div role="alert" className="notice notice-danger">
          <p>{missing ? 'This project no longer exists.' : 'Could not load this project.'}</p>
          {missing ? (
            <Link to="/documentation" className="link mt-2 inline-block font-medium">
              Back to documentation
            </Link>
          ) : (
            <button type="button" className="link mt-2 font-medium" onClick={() => void refetch()}>
              Retry
            </button>
          )}
        </div>
      </Main>
    );
  }
  return <ProjectView key={data.id} project={data} />;
}

function ProjectView({ project }: { project: Project }) {
  const navigate = useNavigate();
  const workspaceId = useActiveWorkspaceId() as string;
  const { update, remove, importRevision } = useDocumentationActions();
  const newest = project.revisions[0]?.version;
  const [selected, setSelected] = useState<number | undefined>(newest);
  const [name, setName] = useState(project.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const revision = useRevision(project.id, selected);

  // A new revision becomes the one on show.
  useEffect(() => setSelected(newest), [newest]);

  const nextVersion = (newest ?? 0) + 1;
  const renameError =
    update.error instanceof ApiError
      ? update.error.message
      : update.error
        ? 'Could not rename.'
        : null;

  return (
    <Main>
      <p className="text-sm">
        <Link to="/documentation" className="link">
          ← All projects
        </Link>
      </p>
      <h1 className="text-2xl font-semibold">{project.name}</h1>

      <form
        className="flex flex-wrap items-end gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() !== '' && name.trim() !== project.name) {
            update.mutate({ id: project.id, changes: { name: name.trim() } });
          }
        }}
      >
        <div>
          <label htmlFor="doc-title" className="field-label">
            Project name
          </label>
          <input
            id="doc-title"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            className="input mt-1"
          />
        </div>
        <button
          type="submit"
          disabled={name.trim() === '' || name.trim() === project.name || update.isPending}
          className="btn btn-secondary"
        >
          Rename
        </button>
        {renameError && (
          <p role="alert" className="text-sm text-danger">
            {renameError}
          </p>
        )}
      </form>

      <section className="card p-4" aria-label="Revisions">
        <h2 className="mb-3 text-base font-semibold">Revisions</h2>
        {project.revisions.length === 0 ? (
          <p className="field-hint">No document yet. Import one below.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Revisions, newest first</caption>
            <thead>
              <tr className="text-fg-secondary">
                <th scope="col" className="py-1 font-medium">
                  Revision
                </th>
                <th scope="col" className="py-1 font-medium">
                  Title
                </th>
                <th scope="col" className="py-1 font-medium">
                  Format
                </th>
                <th scope="col" className="py-1 font-medium">
                  Size
                </th>
                <th scope="col" className="py-1 font-medium">
                  Imported
                </th>
                <th scope="col" className="py-1 font-medium">
                  Read
                </th>
                <th scope="col" className="py-1 font-medium">
                  Export
                </th>
              </tr>
            </thead>
            <tbody>
              {project.revisions.map((item) => (
                <tr key={item.id} className="border-t border-line align-top">
                  <td className="py-2">
                    <button
                      type="button"
                      aria-pressed={selected === item.version}
                      onClick={() => setSelected(item.version)}
                      className="link font-medium"
                    >
                      v{item.version}
                    </button>
                  </td>
                  <td className="py-2">{item.title || '(no title)'}</td>
                  <td className="py-2 uppercase">{item.sourceFormat}</td>
                  <td className="py-2">{formatBytes(item.sizeBytes)}</td>
                  <td className="py-2">{when(item.createdAt)}</td>
                  <td className="py-2">
                    <Link
                      className="link"
                      to={`/documentation/${project.id}/reference?version=${item.version}`}
                      aria-label={`Read the documentation of revision ${item.version}`}
                    >
                      Read
                    </Link>
                  </td>
                  <td className="py-2">
                    <span className="flex gap-3">
                      <a
                        className="link"
                        download
                        href={exportUrl(workspaceId, project.id, 'json', item.version)}
                        aria-label={`Export revision ${item.version} as JSON`}
                      >
                        JSON
                      </a>
                      <a
                        className="link"
                        download
                        href={exportUrl(workspaceId, project.id, 'yaml', item.version)}
                        aria-label={`Export revision ${item.version} as YAML`}
                      >
                        YAML
                      </a>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selected !== undefined && (
        <section className="card p-4" aria-label="Endpoints">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Endpoints in v{selected}</h2>
            <Link
              className="btn btn-primary btn-sm"
              to={`/documentation/${project.id}/reference?version=${selected}`}
            >
              Read the full documentation
            </Link>
          </div>
          {revision.isPending ? (
            <p role="status" className="text-fg-secondary">
              Loading endpoints…
            </p>
          ) : revision.error ? (
            <p role="alert" className="notice notice-danger">
              Could not load this revision.
            </p>
          ) : revision.data.endpoints.length === 0 ? (
            <p className="field-hint">This document has no operations.</p>
          ) : (
            <>
              <ul className="divide-y divide-line text-sm">
                {revision.data.endpoints.map((endpoint, index) => (
                  <li
                    key={`${endpoint.method}:${endpoint.path}:${index}`}
                    className="flex flex-wrap items-baseline gap-x-3 py-1.5"
                  >
                    <MethodBadge method={endpoint.method} />
                    <code className="break-all">{endpoint.path}</code>
                    {endpoint.deprecated && (
                      <span className="rounded bg-warning-soft px-1.5 text-xs text-warning">
                        deprecated
                      </span>
                    )}
                    {endpoint.summary && (
                      <span className="text-fg-secondary">{endpoint.summary}</span>
                    )}
                    {endpoint.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-surface-muted px-1.5 text-xs text-fg-secondary"
                      >
                        {tag}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
              {revision.data.endpointsTruncated && (
                <p className="field-hint mt-2 text-xs">Only the first operations are listed.</p>
              )}
            </>
          )}
        </section>
      )}

      <section className="card space-y-3 p-4" aria-label="Import a revision">
        <h2 className="text-base font-semibold">Import a new revision</h2>
        <p className="field-hint">
          Existing revisions never change. Importing adds revision {nextVersion}.
        </p>
        <ImportPanel
          idPrefix="revision"
          confirmLabel={`Import as revision ${nextVersion}`}
          confirming={importRevision.isPending}
          saveError={importRevision.error}
          onConfirm={(content) => importRevision.mutate({ id: project.id, content })}
        />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {confirmingDelete ? (
          <span
            role="group"
            aria-label="Confirm deleting this project"
            className="flex items-center gap-2 text-sm"
          >
            Delete this project and all its revisions?
            <button
              type="button"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(project.id, {
                  onSuccess: () => void navigate('/documentation', { replace: true }),
                })
              }
              className="btn btn-danger btn-sm"
            >
              Confirm delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="btn btn-danger-outline"
          >
            Delete project
          </button>
        )}
      </div>
      {remove.error && (
        <p role="alert" className="notice notice-danger">
          Could not delete the project. Try again.
        </p>
      )}
    </Main>
  );
}
