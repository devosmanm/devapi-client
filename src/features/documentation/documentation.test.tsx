import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { apiError, mockApi, SESSION } from '../../test/render-app';
import { RequireAuth } from '../auth';
import { documentationRoutes } from './index';
import type { AnalysisReport, Project, ProjectSummary, RevisionDetail } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';
const DOC = `${WS}/documentation`;
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

// These pages are mounted on their own routes, so they can be tested without the app shell.
function renderDocs(route: string) {
  const router = createMemoryRouter([{ element: <RequireAuth />, children: documentationRoutes }], {
    initialEntries: [route],
  });
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

const revision = (version: number, title = 'Pets API') => ({
  id: `rev${version}`,
  version,
  openapiVersion: '3.1.0',
  title,
  sourceFormat: 'json' as const,
  sizeBytes: 2048,
  createdAt: '2026-03-01T10:00:00.000Z',
});
const project = (over: Partial<Project> = {}): Project => ({
  id: 'p1',
  name: 'Pets',
  description: null,
  revisions: [revision(2, 'Pets API v2'), revision(1)],
  createdAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-02T10:00:00.000Z',
  ...over,
});
const summaryOf = (p: Project): ProjectSummary => ({
  id: p.id,
  name: p.name,
  description: p.description,
  revisionCount: p.revisions.length,
  latest: p.revisions[0] ?? null,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});
const report = (over: Partial<AnalysisReport> = {}): AnalysisReport => ({
  valid: true,
  format: 'json',
  openapiVersion: '3.1.0',
  title: 'Pets API',
  apiVersion: '1.0.0',
  errors: [],
  warnings: [],
  unsupported: [],
  accepted: { paths: 2, operations: 3, schemas: 4, securitySchemes: 1, tags: 2, servers: 1 },
  truncated: false,
  ...over,
});
const detail = (version: number, over: Partial<RevisionDetail> = {}): RevisionDetail => ({
  ...revision(version),
  endpoints: [
    {
      method: 'GET',
      path: '/pets',
      summary: 'List pets',
      operationId: 'listPets',
      tags: ['pets'],
      deprecated: false,
    },
    {
      method: 'DELETE',
      path: '/pets/{id}',
      summary: null,
      operationId: null,
      tags: [],
      deprecated: true,
    },
  ],
  endpointsTruncated: false,
  ...over,
});

const body = (
  calls: { method: string; path: string; body: unknown }[],
  method: string,
  path: string,
) => calls.find((c) => c.method === method && c.path === path)?.body;

describe('documentation projects list', () => {
  it('lists projects with their newest title and revision count', async () => {
    mockApi({
      ...ME,
      [`GET ${DOC}`]: {
        body: {
          data: [
            summaryOf(project()),
            summaryOf(project({ id: 'p2', name: 'Empty', revisions: [] })),
          ],
        },
      },
    });
    renderDocs('/documentation');
    expect(await screen.findByRole('link', { name: 'Pets' })).toBeTruthy();
    expect(screen.getByText('Pets API v2 · OpenAPI 3.1.0')).toBeTruthy();
    expect(screen.getByText('2 revisions')).toBeTruthy();
    expect(screen.getByText('0 revisions')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pets' }).getAttribute('href')).toBe(
      '/documentation/p1',
    );
  });

  it('shows an empty state, and an error with Retry', async () => {
    let fail = true;
    mockApi({
      ...ME,
      [`GET ${DOC}`]: () =>
        fail ? apiError(500, 'INTERNAL_ERROR', 'boom') : { body: { data: [] } },
    });
    renderDocs('/documentation');
    expect(await screen.findByText('Could not load your projects.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No documentation projects yet.')).toBeTruthy();
  });

  it('creates an empty project and opens it', async () => {
    const created = project({ id: 'p9', name: 'New one', revisions: [] });
    const { calls } = mockApi({
      ...ME,
      [`GET ${DOC}`]: { body: { data: [] } },
      [`POST ${DOC}`]: { status: 201, body: { data: created } },
      [`GET ${DOC}/p9`]: { body: { data: created } },
    });
    renderDocs('/documentation');
    const create = (await screen.findByRole('button', {
      name: 'Create empty project',
    })) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: ' New one ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create empty project' }));

    expect(await screen.findByRole('heading', { name: 'New one' })).toBeTruthy();
    expect(body(calls, 'POST', DOC)).toEqual({ name: 'New one' });
  });
});

describe('checking and importing a document', () => {
  function openNewProject(checkReply: unknown = { body: { data: report() } }) {
    const created = project({ id: 'p9', name: 'From doc', revisions: [revision(1)] });
    const mocks = mockApi({
      ...ME,
      [`GET ${DOC}`]: { body: { data: [] } },
      [`POST ${DOC}/check`]: checkReply as never,
      [`POST ${DOC}`]: { status: 201, body: { data: created } },
      [`GET ${DOC}/p9`]: { body: { data: created } },
      [`GET ${DOC}/p9/revisions/1`]: { body: { data: detail(1) } },
    });
    renderDocs('/documentation');
    return mocks;
  }
  const openPanel = async () => {
    fireEvent.click(await screen.findByText(/or create it from a document/));
  };
  const textArea = () =>
    screen.getByLabelText('OpenAPI document (JSON or YAML)') as HTMLTextAreaElement;

  it('requires a name and a successful check before the project can be created', async () => {
    const { calls } = openNewProject();
    await openPanel();
    const confirm = () =>
      screen.getByRole('button', {
        name: 'Create project with this document',
      }) as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    expect(screen.getByText('Enter a project name first.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'From doc' } });
    fireEvent.change(textArea(), { target: { value: '{"openapi":"3.1.0"}' } });
    expect(confirm().disabled).toBe(true); // not checked yet

    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));
    expect(await screen.findByText(/Valid OpenAPI 3.1.0 document/)).toBeTruthy();
    expect(screen.getByText(/Nothing is saved until you confirm/)).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === DOC)).toBe(false); // checking saves nothing
    expect(confirm().disabled).toBe(false);

    fireEvent.click(confirm());
    expect(await screen.findByRole('heading', { name: 'From doc' })).toBeTruthy();
    expect(body(calls, 'POST', DOC)).toEqual({ name: 'From doc', content: '{"openapi":"3.1.0"}' });
  });

  it('shows what the document contains', async () => {
    openNewProject();
    await openPanel();
    fireEvent.change(textArea(), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));
    const list = await screen.findByLabelText('What the document contains');
    expect(within(list).getByText('Operations').nextElementSibling?.textContent).toBe('3');
    expect(within(list).getByText('Schemas').nextElementSibling?.textContent).toBe('4');
  });

  it('shows errors with their place and does not allow importing', async () => {
    openNewProject({
      body: {
        data: report({
          valid: false,
          errors: [{ code: 'SCHEMA', message: 'Missing required field "title".', path: '/info' }],
        }),
      },
    });
    await openPanel();
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'X' } });
    fireEvent.change(textArea(), { target: { value: '{}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This document cannot be imported');
    expect(alert.textContent).toContain('1 problem');
    const errors = screen.getByRole('region', { name: 'Errors' });
    expect(within(errors).getByText('Missing required field "title".')).toBeTruthy();
    expect(within(errors).getByText('/info')).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: 'Create project with this document',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('shows warnings and kept-but-not-interpreted items without blocking the import', async () => {
    openNewProject({
      body: {
        data: report({
          warnings: [
            {
              code: 'UNRESOLVED_REF',
              message: 'The reference "#/nope" does not point to anything.',
              path: '/a/$ref',
            },
          ],
          unsupported: [
            {
              code: 'WEBHOOKS',
              message: 'Webhooks are kept in the document but are not interpreted by this app.',
              path: '/webhooks',
            },
          ],
        }),
      },
    });
    await openPanel();
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'X' } });
    fireEvent.change(textArea(), { target: { value: '{}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));

    expect(await screen.findByRole('region', { name: 'Warnings' })).toBeTruthy();
    const kept = screen.getByRole('region', { name: 'Kept but not interpreted' });
    expect(within(kept).getByText(/Webhooks are kept/)).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: 'Create project with this document',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it('asks for a new check when the text changes after checking', async () => {
    openNewProject();
    await openPanel();
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'X' } });
    fireEvent.change(textArea(), { target: { value: 'one' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));
    await screen.findByText(/Valid OpenAPI/);

    fireEvent.change(textArea(), { target: { value: 'two' } });
    expect(screen.queryByText(/Valid OpenAPI/)).toBeNull();
    expect(screen.getByText(/changed since it was checked/)).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: 'Create project with this document',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('reads a chosen file into the box, and refuses one that is too large without reading it', async () => {
    openNewProject();
    await openPanel();
    const input = screen.getByLabelText('Choose an OpenAPI file');
    const file = new File(['ignored'], 'api.yaml', { type: 'application/yaml' });
    Object.defineProperty(file, 'text', { value: () => Promise.resolve('openapi: 3.1.0') });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(textArea().value).toBe('openapi: 3.1.0'));

    const huge = new File(['x'], 'huge.json');
    const read = vi.fn(() => Promise.resolve('never'));
    Object.defineProperty(huge, 'size', { value: 3 * 1024 * 1024 });
    Object.defineProperty(huge, 'text', { value: read });
    fireEvent.change(input, { target: { files: [huge] } });
    expect(await screen.findByText(/huge.json is 3.0 MB. The limit is 2.0 MB/)).toBeTruthy();
    expect(read).not.toHaveBeenCalled();
    expect(textArea().value).toBe('openapi: 3.1.0'); // unchanged
  });

  it('shows what the server says when it refuses at save time', async () => {
    const { calls } = openNewProject();
    mockApi({
      ...ME,
      [`GET ${DOC}`]: { body: { data: [] } },
      [`POST ${DOC}/check`]: { body: { data: report() } },
      [`POST ${DOC}`]: apiError(
        422,
        'VALIDATION_ERROR',
        'The OpenAPI document is not valid, so nothing was saved.',
        [{ field: 'content/info', message: 'Missing required field "title".' }],
      ),
    });
    expect(calls).toBeDefined();
    await openPanel();
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'X' } });
    fireEvent.change(textArea(), { target: { value: '{}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));
    await screen.findByText(/Valid OpenAPI/);
    fireEvent.click(screen.getByRole('button', { name: 'Create project with this document' }));
    expect(
      await screen.findByText('The OpenAPI document is not valid, so nothing was saved.'),
    ).toBeTruthy();
    expect(screen.getByText('Missing required field "title".')).toBeTruthy();
  });
});

describe('a project', () => {
  function openProject(p: Project = project()) {
    let current = p;
    return mockApi({
      ...ME,
      [`GET ${DOC}`]: () => ({ body: { data: [summaryOf(current)] } }),
      [`GET ${DOC}/p1`]: () => ({ body: { data: current } }),
      [`GET ${DOC}/p1/revisions/2`]: { body: { data: detail(2) } },
      [`GET ${DOC}/p1/revisions/1`]: {
        body: {
          data: detail(1, {
            endpoints: [
              {
                method: 'POST',
                path: '/old',
                summary: 'Old one',
                operationId: null,
                tags: [],
                deprecated: false,
              },
            ],
          }),
        },
      },
      [`GET ${DOC}/p1/revisions/3`]: { body: { data: detail(3) } },
      [`POST ${DOC}/check`]: { body: { data: report() } },
      [`POST ${DOC}/p1/revisions`]: () => {
        current = { ...current, revisions: [revision(3, 'Third'), ...current.revisions] };
        return { status: 201, body: { data: revision(3, 'Third') } };
      },
      [`PATCH ${DOC}/p1`]: ({ body: sent }) => {
        current = { ...current, ...(sent as object) };
        return { body: { data: current } };
      },
      [`DELETE ${DOC}/p1`]: { status: 204 },
    });
  }

  it('shows revisions, newest first, with export links for each format', async () => {
    openProject();
    renderDocs('/documentation/p1');
    const table = await screen.findByRole('table', { name: 'Revisions, newest first' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Pets API v2')).toBeTruthy();

    expect(
      screen.getByRole('link', { name: 'Export revision 2 as JSON' }).getAttribute('href'),
    ).toBe(`${DOC}/p1/export?format=json&version=2`);
    expect(
      screen.getByRole('link', { name: 'Export revision 1 as YAML' }).getAttribute('href'),
    ).toBe(`${DOC}/p1/export?format=yaml&version=1`);
    expect(
      screen.getByRole('link', { name: 'Export revision 1 as YAML' }).hasAttribute('download'),
    ).toBe(true);
  });

  it('lists the endpoints of the newest revision, and of another one when chosen', async () => {
    openProject();
    renderDocs('/documentation/p1');
    const endpoints = await screen.findByRole('region', { name: 'Endpoints' });
    expect(await within(endpoints).findByText('/pets')).toBeTruthy();
    expect(within(endpoints).getByText('List pets')).toBeTruthy();
    expect(within(endpoints).getByText('deprecated')).toBeTruthy();
    expect(within(endpoints).getByText('pets')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'v1' }));
    expect(await within(endpoints).findByText('Old one')).toBeTruthy();
    expect(within(endpoints).queryByText('List pets')).toBeNull();
  });

  it('shows document text as text only: HTML in a summary never becomes an element', async () => {
    const hostile = '<img src=x onerror="window.__pwned=1"><b>bold</b>';
    mockApi({
      ...ME,
      [`GET ${DOC}/p1`]: { body: { data: project() } },
      [`GET ${DOC}/p1/revisions/2`]: {
        body: {
          data: detail(2, {
            endpoints: [
              {
                method: 'GET',
                path: '/x',
                summary: hostile,
                operationId: null,
                tags: [hostile],
                deprecated: false,
              },
            ],
          }),
        },
      },
    });
    const { container } = renderDocs('/documentation/p1');
    await screen.findAllByText(hostile);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect((window as unknown as Record<string, unknown>)['__pwned']).toBeUndefined();
  });

  it('imports a new revision only after a check, then shows it as the newest', async () => {
    const { calls } = openProject();
    renderDocs('/documentation/p1');
    await screen.findByRole('table', { name: 'Revisions, newest first' });

    const confirm = () =>
      screen.getByRole('button', { name: 'Import as revision 3' }) as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('OpenAPI document (JSON or YAML)'), {
      target: { value: '{"a":1}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));
    await screen.findByText(/Valid OpenAPI/);
    fireEvent.click(confirm());

    await waitFor(() =>
      expect(body(calls, 'POST', `${DOC}/p1/revisions`)).toEqual({ content: '{"a":1}' }),
    );
    expect(await screen.findByRole('button', { name: 'v3' })).toBeTruthy();
    expect(screen.getByText('Third')).toBeTruthy();
    expect(screen.getByText(/Importing adds revision 4/)).toBeTruthy();
  });

  it('explains the revision limit in the server’s words', async () => {
    mockApi({
      ...ME,
      [`GET ${DOC}/p1`]: { body: { data: project() } },
      [`GET ${DOC}/p1/revisions/2`]: { body: { data: detail(2) } },
      [`POST ${DOC}/check`]: { body: { data: report() } },
      [`POST ${DOC}/p1/revisions`]: apiError(
        422,
        'LIMIT_EXCEEDED',
        'A project can keep at most 20 revisions.',
      ),
    });
    renderDocs('/documentation/p1');
    fireEvent.change(await screen.findByLabelText('OpenAPI document (JSON or YAML)'), {
      target: { value: '{}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check document' }));
    await screen.findByText(/Valid OpenAPI/);
    fireEvent.click(screen.getByRole('button', { name: 'Import as revision 3' }));
    expect(await screen.findByText('A project can keep at most 20 revisions.')).toBeTruthy();
  });

  it('renames the project', async () => {
    const { calls } = openProject();
    renderDocs('/documentation/p1');
    const rename = (await screen.findByRole('button', { name: 'Rename' })) as HTMLButtonElement;
    expect(rename.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    await waitFor(() => expect(body(calls, 'PATCH', `${DOC}/p1`)).toEqual({ name: 'Renamed' }));
  });

  it('deletes only after confirmation, then returns to the list', async () => {
    const { calls } = openProject();
    renderDocs('/documentation/p1');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete project' }));
    const group = screen.getByRole('group', { name: 'Confirm deleting this project' });
    fireEvent.click(within(group).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Delete project' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    expect(await screen.findByRole('heading', { name: 'API documentation' })).toBeTruthy();
  });

  it('says when a project has no document yet, and when it no longer exists', async () => {
    mockApi({ ...ME, [`GET ${DOC}/p1`]: { body: { data: project({ revisions: [] }) } } });
    renderDocs('/documentation/p1');
    expect(await screen.findByText('No document yet. Import one below.')).toBeTruthy();
    expect(screen.getByText(/Importing adds revision 1/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Endpoints' })).toBeNull();
    cleanup();

    mockApi({
      ...ME,
      [`GET ${DOC}/p1`]: apiError(404, 'NOT_FOUND', 'Documentation project not found.'),
    });
    renderDocs('/documentation/p1');
    expect(await screen.findByText('This project no longer exists.')).toBeTruthy();
  });
});

describe('in the app', () => {
  it('is reachable from the main navigation', async () => {
    const { renderApp } = await import('../../test/render-app');
    mockApi({
      ...ME,
      [`GET ${DOC}`]: { body: { data: [summaryOf(project())] } },
    });
    renderApp('/');
    const links = await screen.findAllByRole('link', { name: 'Documentation' });
    fireEvent.click(links[0]!);
    expect(await screen.findByRole('heading', { name: 'API documentation' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Pets' })).toBeTruthy();
  });
});
