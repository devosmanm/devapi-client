import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { apiError, mockApi, SESSION } from '../../../test/render-app';
import { RequireAuth } from '../../auth';
import { documentationRoutes } from '../index';
import type { Project } from '../types';
import { PETSTORE } from './fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';
const DOC = `${WS}/documentation`;
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

function renderAt(route: string) {
  const router = createMemoryRouter([{ element: <RequireAuth />, children: documentationRoutes }], {
    initialEntries: [route],
  });
  const view = render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, router };
}

const revision = (version: number, title = 'Pet Store') => ({
  id: `rev${version}`,
  version,
  openapiVersion: '3.1.0',
  title,
  sourceFormat: 'json' as const,
  sizeBytes: 2048,
  createdAt: '2026-03-01T10:00:00.000Z',
});
const project = (revisions = [revision(2), revision(1, 'Old Pet Store')]): Project => ({
  id: 'p1',
  name: 'Pets',
  description: null,
  revisions,
  createdAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-02T10:00:00.000Z',
});
const exportPath = (version: number) => `${DOC}/p1/export?format=json&version=${version}`;

/** A fake server serving the project and the document of each revision. */
function open(document: unknown = PETSTORE, extra: Record<string, unknown> = {}) {
  const mocks = mockApi({
    ...ME,
    [`GET ${DOC}/p1`]: { body: { data: project() } },
    [`GET ${exportPath(2)}`]: { body: document },
    ...extra,
  });
  return mocks;
}
const REFERENCE = '/documentation/p1/reference?version=2';
const ready = async () => screen.findByRole('heading', { name: /Pet Store/ });
const nav = () => screen.getByRole('navigation', { name: 'API reference' });
const content = () => screen.getByLabelText('Documentation content');
const openTag = (name: RegExp) => fireEvent.click(within(nav()).getByRole('button', { name }));
const openEndpoint = (name: RegExp) => fireEvent.click(within(nav()).getByRole('button', { name }));

describe('the overview', () => {
  it('shows what the API is, where it lives and who to ask', async () => {
    open();
    renderAt(REFERENCE);
    const title = await ready();
    expect(title.textContent).toContain('version 2.1.0');
    expect(screen.getByText('OpenAPI 3.1.0')).toBeTruthy();
    expect(screen.getByText('Pets and their owners')).toBeTruthy();
    // Two paragraphs, and the line break inside the second one is kept.
    expect(screen.getByText('First paragraph about the API.')).toBeTruthy();
    expect(screen.getByText(/Second paragraph with a line break\./).tagName).toBe('P');
    const servers = within(screen.getByLabelText('Servers'));
    expect(servers.getByText('https://api.example.com/v2')).toBeTruthy();
    expect(servers.getByText(/Production/)).toBeTruthy();
    expect(screen.getByText(/api@example.com/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'MIT' }).getAttribute('href')).toBe(
      'https://example.com/license',
    );
  });

  it('lists the endpoints by tag with counts, and says what it could not show', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    const tags = within(screen.getByLabelText('Endpoints by tag'));
    expect(tags.getByText('Endpoints (5)')).toBeTruthy();
    expect(tags.getByRole('button', { name: 'pets' }).parentElement!.textContent).toContain(
      '4 endpoints',
    );
    expect(tags.getByRole('button', { name: 'owners' }).parentElement!.textContent).toContain(
      '1 endpoint',
    );
    expect(tags.getByRole('button', { name: 'Untagged' })).toBeTruthy();
    expect(
      within(screen.getByLabelText('Notes about this document')).getByText(
        'Webhooks are in the document but are not shown here.',
      ),
    ).toBeTruthy();
  });

  it('opens the first endpoint of a tag from the overview', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    fireEvent.click(
      within(screen.getByLabelText('Endpoints by tag')).getByRole('button', { name: 'owners' }),
    );
    expect(await screen.findByRole('article', { name: 'GET /pets/{id}' })).toBeTruthy();
  });
});

describe('navigation', () => {
  it('groups endpoints by tag in the side list, and opens one on a click', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    // Collapsed at first: only the tags show.
    expect(within(nav()).queryByRole('button', { name: /List pets/ })).toBeNull();
    const pets = within(nav()).getByRole('button', { name: /^pets/ });
    expect(pets.getAttribute('aria-expanded')).toBe('false');
    openTag(/^pets/);
    expect(pets.getAttribute('aria-expanded')).toBe('true');
    openEndpoint(/List pets/);

    const article = await screen.findByRole('article', { name: 'GET /pets' });
    expect(within(article).getByText('Returns every pet.')).toBeTruthy();
    expect(
      within(nav())
        .getByRole('button', { name: /List pets/ })
        .getAttribute('aria-current'),
    ).toBe('page');
    // Collapse again.
    openTag(/^pets/);
    expect(within(nav()).queryByRole('button', { name: /List pets/ })).toBeNull();
  });

  it('moves to the next and previous endpoint of the tag', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    openTag(/^pets/);
    openEndpoint(/List pets/);
    const first = await screen.findByRole('article', { name: 'GET /pets' });
    fireEvent.click(within(first).getByRole('button', { name: /POST \/pets →/ }));
    const second = await screen.findByRole('article', { name: 'POST /pets' });
    expect(within(second).getByRole('button', { name: /← GET \/pets/ })).toBeTruthy();
    fireEvent.click(within(second).getByRole('button', { name: /← GET \/pets/ }));
    expect(await screen.findByRole('article', { name: 'GET /pets' })).toBeTruthy();
  });

  it('keeps the place in the address, so reloading or sharing returns to it', async () => {
    open();
    const { router } = renderAt(REFERENCE);
    await ready();
    openTag(/^pets/);
    openEndpoint(/Add a pet/);
    await screen.findByRole('article', { name: 'POST /pets' });
    expect(router.state.location.search).toContain('view=op');
    expect(router.state.location.search).toContain('version=2');
    cleanup();

    open();
    renderAt(
      `/documentation/p1/reference?version=2&view=op&op=${encodeURIComponent('DELETE /pets/{id}')}`,
    );
    expect(await screen.findByRole('article', { name: 'DELETE /pets/{id}' })).toBeTruthy();
  });

  it('says so when the address names something that is not in this revision', async () => {
    open();
    renderAt('/documentation/p1/reference?version=2&view=op&op=GET%20%2Fnope');
    expect(
      await screen.findByText('This endpoint is not in this revision of the document.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the overview' }));
    expect(await ready()).toBeTruthy();
    cleanup();

    open();
    renderAt('/documentation/p1/reference?version=2&view=schema&schema=Nope');
    expect(
      await screen.findByText('This schema is not in this revision of the document.'),
    ).toBeTruthy();
  });

  it('switches revision', async () => {
    open(PETSTORE, {
      [`GET ${exportPath(1)}`]: {
        body: { openapi: '3.1.0', info: { title: 'Old Pet Store', version: '1.0.0' }, paths: {} },
      },
    });
    renderAt(REFERENCE);
    await ready();
    fireEvent.change(screen.getByLabelText('Revision'), { target: { value: '1' } });
    expect(await screen.findByRole('heading', { name: /Old Pet Store/ })).toBeTruthy();
    expect(screen.getByText('This document has no endpoints.')).toBeTruthy();
  });
});

describe('an endpoint', () => {
  async function show(name: RegExp, tag: RegExp = /^pets/) {
    open();
    renderAt(REFERENCE);
    await ready();
    openTag(tag);
    openEndpoint(name);
    return within(await screen.findByRole('article'));
  }

  it('shows parameters from the path, the operation and a shared definition', async () => {
    const article = await show(/List pets/);
    const parameters = within(article.getByLabelText('Parameters'));
    expect(parameters.getByText('trace')).toBeTruthy();
    expect(parameters.getByText('limit')).toBeTruthy();
    expect(parameters.getByText('cursor')).toBeTruthy();
    expect(parameters.getByText('Page cursor')).toBeTruthy();
    expect(parameters.getByText('How many')).toBeTruthy();
    expect(parameters.getByText(/minimum: 1 · maximum: 100/)).toBeTruthy();
    expect(parameters.getByLabelText('Example: Example').textContent).toBe('10');
  });

  it('shows a path parameter as required', async () => {
    const article = await show(/Get a pet/, /^owners/);
    expect(within(article.getByLabelText('Parameters')).getByText('required')).toBeTruthy();
  });

  it('shows the request body, its schema and a generated example', async () => {
    const article = await show(/Add a pet/);
    const body = within(article.getByLabelText('Request body'));
    expect(body.getAllByText('required').length).toBeGreaterThan(0);
    expect(body.getByText('The pet to add')).toBeTruthy();
    expect(body.getByText('application/json')).toBeTruthy();
    expect(body.getAllByText('NewPet').length).toBeGreaterThan(0);
    expect(body.getByText('generated, not from the document')).toBeTruthy();
    expect(
      JSON.parse(body.getByLabelText('Example: Generated from the schema').textContent as string),
    ).toEqual({ name: 'Rex', tag: 'string', kind: 'dog' });
  });

  it('shows responses in order with their headers and the examples the document gives', async () => {
    const article = await show(/List pets/);
    const responses = within(article.getByLabelText('Responses'));
    const statuses = responses.getAllByText(/^(200|default)$/).map((node) => node.textContent);
    expect(statuses).toEqual(['200', 'default']);
    expect(responses.getByText('A list of pets')).toBeTruthy();
    expect(responses.getByText('Success')).toBeTruthy();
    expect(responses.getByText(/X-Next/)).toBeTruthy();
    expect(responses.getByText('Two pets')).toBeTruthy();
    expect(JSON.parse(responses.getByLabelText('Example: Two pets').textContent as string)).toEqual(
      [
        { id: 1, name: 'Rex' },
        { id: 2, name: 'Tom' },
      ],
    );
  });

  it('shows a deprecated endpoint as deprecated, and "no authentication" where the document says so', async () => {
    const article = await show(/Remove a pet/);
    expect(article.getByText('deprecated')).toBeTruthy();
    expect(article.getByText('No authentication is required.')).toBeTruthy();
  });

  it('shows the authentication an endpoint needs, with scopes and alternatives', async () => {
    const article = await show(/Add a pet/);
    const security = within(article.getByLabelText('Authentication'));
    expect(security.getByText('Any one of these is enough:')).toBeTruthy();
    expect(security.getByText('oauth')).toBeTruthy();
    expect(security.getByText(/OAuth 2\.0/)).toBeTruthy();
    expect(security.getByText('write:pets')).toBeTruthy();
    expect(security.getByText('apiKey')).toBeTruthy();
    // And the default of the document where the endpoint says nothing.
    cleanup();
    const other = await show(/List pets/);
    expect(
      within(other.getByLabelText('Authentication')).getByText(
        /API key in the header named X-API-Key/,
      ),
    ).toBeTruthy();
  });

  it("applies the document's default authentication to an endpoint that says nothing", async () => {
    const article = await show(/Health check/, /Untagged/);
    expect(
      within(article.getByLabelText('Authentication')).getByText(
        /API key in the header named X-API-Key/,
      ),
    ).toBeTruthy();
  });

  it('says plainly when nothing is declared anywhere', async () => {
    open({
      openapi: '3.1.0',
      info: { title: 'Pet Store', version: '1' },
      paths: { '/a': { get: { summary: 'A' } } },
    });
    renderAt(REFERENCE);
    await ready();
    openEndpoint(/GET\s*\/a/);
    const article = within(await screen.findByRole('article', { name: 'GET /a' }));
    expect(
      article.getByText('No authentication requirements are declared for this endpoint.'),
    ).toBeTruthy();
  });

  it('leads from an authentication requirement to the schemes page', async () => {
    const article = await show(/Add a pet/);
    fireEvent.click(
      within(article.getByLabelText('Authentication')).getByRole('button', { name: 'oauth' }),
    );
    expect(await screen.findByRole('heading', { name: 'Authentication' })).toBeTruthy();
    expect(screen.getByText('Scope write:pets: Modify pets')).toBeTruthy();
    expect(screen.getByText('authorizationUrl: https://auth.example.com/authorize')).toBeTruthy();
    expect(screen.getByText('HTTP bearer (JWT)')).toBeTruthy();
  });
});

describe('schemas', () => {
  it('opens a schema from the list and from a reference, with its properties', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    fireEvent.click(within(nav()).getByRole('button', { name: /^Schemas/ }));
    fireEvent.click(within(nav()).getByRole('button', { name: 'NewPet' }));

    const heading = await screen.findByRole('heading', { name: /Schema NewPet/ });
    expect(heading).toBeTruthy();
    const page = within(content());
    expect(page.getByText('name')).toBeTruthy();
    expect(page.getByText('required')).toBeTruthy();
    expect(page.getByText(/min length: 1 · max length: 80/)).toBeTruthy();
    expect(page.getByText('nullable')).toBeTruthy();
    expect(page.getByText('"dog"')).toBeTruthy();

    // Pet -> owner -> Owner: a reference leads on to the next schema.
    fireEvent.click(within(nav()).getByRole('button', { name: 'Pet' }));
    await screen.findByRole('heading', { name: /Schema Pet/ });
    fireEvent.click(
      within(content()).getAllByRole('button', { name: 'Open the Owner schema' })[0]!,
    );
    expect(await screen.findByRole('heading', { name: /Schema Owner/ })).toBeTruthy();
  });

  it('shows a schema that refers to itself as a link, not an endless copy', async () => {
    open();
    renderAt(`${REFERENCE}&view=schema&schema=Owner`);
    await screen.findByRole('heading', { name: /Schema Owner/ });
    const links = within(content()).getAllByRole('button', { name: 'Open the Owner schema' });
    expect(links.length).toBeGreaterThan(0);
  });
});

describe('search', () => {
  it('finds endpoints by tag, by method, by summary and by path, and counts them', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    const box = screen.getByLabelText('Search the documentation');

    fireEvent.change(box, { target: { value: 'owners' } });
    expect(within(nav()).getByRole('status').textContent).toMatch(/1 endpoint and 0 schemas match/);
    expect(within(nav()).getByRole('button', { name: /GET\s*\/pets\/\{id\}/ })).toBeTruthy();

    fireEvent.change(box, { target: { value: 'delete' } });
    expect(within(nav()).getByRole('button', { name: /Remove a pet/ })).toBeTruthy();

    fireEvent.change(box, { target: { value: 'health' } });
    expect(within(nav()).getByRole('button', { name: /Health check/ })).toBeTruthy();

    // Every word must match.
    fireEvent.change(box, { target: { value: 'pets post' } });
    expect(within(nav()).getByRole('status').textContent).toMatch(/1 endpoint/);
    fireEvent.change(box, { target: { value: 'pets zzz' } });
    expect(within(nav()).getByRole('status').textContent).toMatch(
      /0 endpoints and 0 schemas match/,
    );
  });

  it('finds schemas by name and operation ids and descriptions', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    const box = screen.getByLabelText('Search the documentation');
    fireEvent.change(box, { target: { value: 'newpet' } });
    expect(within(nav()).getByRole('button', { name: 'NewPet' })).toBeTruthy();
    fireEvent.change(box, { target: { value: 'listpets' } });
    expect(within(nav()).getByRole('button', { name: /List pets/ })).toBeTruthy();
    fireEvent.change(box, { target: { value: 'every pet' } });
    expect(within(nav()).getByRole('button', { name: /List pets/ })).toBeTruthy();
  });

  it('opens a result, keeps the search, and can be cleared', async () => {
    open();
    renderAt(REFERENCE);
    await ready();
    const box = screen.getByLabelText('Search the documentation') as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'add' } });
    fireEvent.click(within(nav()).getByRole('button', { name: /Add a pet/ }));
    expect(await screen.findByRole('article', { name: 'POST /pets' })).toBeTruthy();
    expect(box.value).toBe('add');
    fireEvent.click(within(nav()).getByRole('button', { name: 'Clear search' }));
    expect(box.value).toBe('');
    expect(within(nav()).getByRole('button', { name: /^pets/ })).toBeTruthy();
  });
});

describe('reaching the viewer', () => {
  it('is linked from every revision and from the endpoint list of the project page', async () => {
    mockApi({
      ...ME,
      [`GET ${DOC}/p1`]: { body: { data: project() } },
      [`GET ${DOC}/p1/revisions/2`]: {
        body: { data: { ...revision(2), endpoints: [], endpointsTruncated: false } },
      },
    });
    renderAt('/documentation/p1');
    const link = await screen.findByRole('link', { name: 'Read the documentation of revision 1' });
    expect(link.getAttribute('href')).toBe('/documentation/p1/reference?version=1');
    expect(
      screen.getByRole('link', { name: 'Read the full documentation' }).getAttribute('href'),
    ).toBe('/documentation/p1/reference?version=2');
  });

  it('defaults to the newest revision', async () => {
    open();
    renderAt('/documentation/p1/reference');
    expect(await ready()).toBeTruthy();
  });
});

describe('when things go wrong', () => {
  it('explains a project that is gone, and one with no document', async () => {
    mockApi({ ...ME, [`GET ${DOC}/p1`]: apiError(404, 'NOT_FOUND', 'x') });
    renderAt(REFERENCE);
    expect(await screen.findByText('This project no longer exists.')).toBeTruthy();
    cleanup();

    mockApi({ ...ME, [`GET ${DOC}/p1`]: { body: { data: project([]) } } });
    renderAt('/documentation/p1/reference');
    expect(await screen.findByText(/no document yet/)).toBeTruthy();
  });

  it('shows the server’s message when the document cannot be loaded, and can retry', async () => {
    let fail = true;
    open(PETSTORE, {
      [`GET ${exportPath(2)}`]: () =>
        fail
          ? apiError(
              422,
              'VALIDATION_ERROR',
              'This revision no longer passes validation, so it cannot be exported.',
            )
          : { body: PETSTORE },
    });
    renderAt(REFERENCE);
    expect(await screen.findByText(/no longer passes validation/)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await ready()).toBeTruthy();
  });

  it('says so when the stored text is not readable JSON', async () => {
    const mocks = open();
    const base = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn((path: string, init?: RequestInit) =>
        path === exportPath(2)
          ? Promise.resolve(new Response('{ not json', { status: 200 }))
          : base(path, init),
      ),
    );
    renderAt(REFERENCE);
    expect(await screen.findByText('The stored document could not be read.')).toBeTruthy();
    expect(mocks.calls).toBeDefined();
  });

  it('refuses to draw something that is not an OpenAPI object', async () => {
    for (const document of [[], 42, 'text', true]) {
      open(document);
      renderAt(REFERENCE);
      expect(
        await screen.findByText(/This document cannot be displayed/),
        JSON.stringify(document),
      ).toBeTruthy();
      cleanup();
    }
  });

  it('draws a very broken document without crashing, and says what it skipped', async () => {
    open({
      openapi: 3,
      info: [],
      servers: 'x',
      tags: 5,
      paths: {
        '/a': 'nope',
        '/b': { get: { parameters: 'x', responses: 'x', requestBody: 7, security: 3 } },
      },
      components: { schemas: 4, securitySchemes: [] },
    });
    renderAt(REFERENCE);
    expect(await screen.findByRole('heading', { name: 'Untitled API' })).toBeTruthy();
    expect(screen.getByText(/1 entry was skipped/)).toBeTruthy();
    const tag = within(nav()).getByRole('button', { name: /Untagged/ });
    if (tag.getAttribute('aria-expanded') === 'false') fireEvent.click(tag);
    openEndpoint(/GET\s*\/b/);
    const article = within(await screen.findByRole('article', { name: 'GET /b' }));
    expect(article.getByText('This endpoint has no parameters.')).toBeTruthy();
    expect(article.getByText('No responses are described.')).toBeTruthy();
  });

  it('copes with a large document', async () => {
    const paths = Object.fromEntries(
      Array.from({ length: 3000 }, (_, i) => [
        `/items/${i}`,
        { get: { tags: [`group${i % 30}`], summary: `Item ${i}` } },
      ]),
    );
    open({ openapi: '3.1.0', info: { title: 'Big API', version: '1' }, paths });
    renderAt(REFERENCE);
    expect(await screen.findByRole('heading', { name: /Big API/ })).toBeTruthy();
    expect(screen.getByText('Endpoints (3000)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search the documentation'), {
      target: { value: 'item 2999' },
    });
    expect(within(nav()).getByRole('button', { name: /Item 2999/ })).toBeTruthy();
  });
});
