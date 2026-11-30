import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { mockApi, SESSION } from '../../../test/render-app';
import { RequireAuth } from '../../auth';
import { documentationRoutes } from '../index';
import { PETSTORE } from './fixtures';

// How the reference reads: property tables, examples with Copy, the "On this page" list and the
// layout on smaller screens.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'clipboard');
});

const WS = '/api/v1/workspaces/w1';
const DOC = `${WS}/documentation`;
const REFERENCE = '/documentation/p1/reference?version=1';

function renderAt(route: string, document: unknown = PETSTORE) {
  mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${DOC}/p1`]: {
      body: {
        data: {
          id: 'p1',
          name: 'Pets',
          description: null,
          revisions: [
            {
              id: 'rev1',
              version: 1,
              openapiVersion: '3.1.0',
              title: 'Pet Store',
              sourceFormat: 'json',
              sizeBytes: 2048,
              createdAt: '2026-03-01T10:00:00.000Z',
            },
          ],
          createdAt: '2026-03-01T10:00:00.000Z',
          updatedAt: '2026-03-02T10:00:00.000Z',
        },
      },
    },
    [`GET ${DOC}/p1/export?format=json&version=1`]: { body: document },
  });
  const router = createMemoryRouter([{ element: <RequireAuth />, children: documentationRoutes }], {
    initialEntries: [route],
  });
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

/** Screens of a given width: only the queries "min-width: N" up to that width match. */
function screenWidth(pixels: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: pixels >= min,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

const nav = () => screen.getByRole('navigation', { name: 'API reference' });
const outline = () => screen.findByRole('navigation', { name: 'On this page' });

describe('schema tables', () => {
  it('lists properties with their type, and says required or optional in words', async () => {
    renderAt(`${REFERENCE}&view=schema&schema=NewPet`);
    const table = await screen.findByRole('table', { name: 'Properties' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Property', 'Type', 'Description']);
    const row = (name: string) => within(table).getByText(name).closest('tr') as HTMLElement;
    expect(within(row('name')).getByText('required')).toBeTruthy();
    expect(within(row('name')).getByText(/min length: 1 · max length: 80/)).toBeTruthy();
    expect(within(row('tag')).getByText('optional')).toBeTruthy();
    expect(within(row('tag')).getByText('nullable')).toBeTruthy();
    expect(within(row('kind')).getByText('"dog"')).toBeTruthy();
    expect(within(row('kind')).getByText('"fish"')).toBeTruthy();
  });

  it('shows read-only in words, and a property with parts has a button that opens them', async () => {
    renderAt(`${REFERENCE}&view=schema&schema=Pet`);
    const table = await screen.findAllByRole('table', { name: 'Properties' });
    expect(table.length).toBeGreaterThan(1);
    expect(screen.getByText('read only')).toBeTruthy();

    // The first level starts open, and deeper levels start closed.
    const owner = screen.getByRole('button', { name: 'Collapse owner' });
    expect(owner.getAttribute('aria-expanded')).toBe('true');
    const pets = screen.getByRole('button', { name: 'Expand pets' });
    expect(pets.getAttribute('aria-expanded')).toBe('false');
    // Closed parts are still in the page, only hidden: nothing is lost.
    expect(pets.closest('tr')?.nextElementSibling?.hasAttribute('hidden')).toBe(true);

    fireEvent.click(pets);
    expect(screen.getByRole('button', { name: 'Collapse pets' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Collapse pets' }).closest('tr')?.nextElementSibling,
    ).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Collapse pets' })
        .closest('tr')
        ?.nextElementSibling?.hasAttribute('hidden'),
    ).toBe(false);
  });

  it('expands and collapses everything at once', async () => {
    renderAt(`${REFERENCE}&view=schema&schema=Pet`);
    await screen.findAllByRole('table', { name: 'Properties' });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByRole('button', { name: /^Collapse (owner|pets)$/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Expand owner' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByRole('button', { name: 'Collapse owner' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse pets' })).toBeTruthy();
  });

  it('shows parameters as a table with the place, required or optional, and the type', async () => {
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    const table = await screen.findByRole('table', { name: 'Parameters' });
    const row = (name: string) => within(table).getByText(name).closest('tr') as HTMLElement;
    expect(within(row('limit')).getByText('query')).toBeTruthy();
    expect(within(row('limit')).getByText('optional')).toBeTruthy();
    expect(within(row('limit')).getByText('integer')).toBeTruthy();
  });

  it('shows the headers of a response as a table', async () => {
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    const table = await screen.findByRole('table', { name: 'Response headers' });
    expect(within(table).getByText('X-Next')).toBeTruthy();
    expect(within(table).getByText('Next page token')).toBeTruthy();
  });
});

describe('examples', () => {
  const addPet = `${REFERENCE}&view=op&op=${encodeURIComponent('POST /pets')}`;

  it('keeps the schema and the examples apart, and says where each example came from', async () => {
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    const responses = within(await screen.findByLabelText('Responses'));
    expect(responses.getAllByRole('heading', { name: 'Schema' }).length).toBeGreaterThan(0);
    expect(responses.getAllByRole('heading', { name: 'Example' }).length).toBeGreaterThan(0);
    expect(responses.getByText('from the OpenAPI document')).toBeTruthy();
  });

  it('labels an example made from the schema as generated', async () => {
    renderAt(addPet);
    const body = within(await screen.findByLabelText('Request body'));
    expect(body.getByText('generated, not from the document')).toBeTruthy();
    expect(body.queryByText('from the OpenAPI document')).toBeNull();
  });

  it('copies the example and confirms it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    renderAt(addPet);
    const body = within(await screen.findByLabelText('Request body'));
    const shown = body.getByLabelText('Example: Generated from the schema').textContent;
    fireEvent.click(body.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(shown));
    expect(await body.findByText('Copied')).toBeTruthy();
  });

  it('says so when the browser does not allow copying', async () => {
    stubClipboard(() => Promise.reject(new Error('blocked')));
    renderAt(addPet);
    const body = within(await screen.findByLabelText('Request body'));
    fireEvent.click(body.getByRole('button', { name: 'Copy' }));
    expect(await body.findByText('Could not copy')).toBeTruthy();
  });

  it('colours JSON, and shows a long example shortened with a way to see all of it', async () => {
    const items = Array.from({ length: 30 }, (_, index) => ({ id: index, name: `Item ${index}` }));
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /things')}`, {
      openapi: '3.1.0',
      info: { title: 'Pet Store', version: '1' },
      paths: {
        '/things': {
          get: {
            responses: {
              '200': {
                description: 'ok',
                content: { 'application/json': { example: items } },
              },
            },
          },
        },
      },
    });
    const example = await screen.findByLabelText('Example: Example');
    // Coloured: keys, strings and numbers are in separate pieces, and the text is unchanged.
    expect(example.querySelector('.text-code-key')).toBeTruthy();
    expect(example.querySelector('.text-code-string')).toBeTruthy();
    expect(JSON.parse(example.textContent as string)).toEqual(items);

    const more = screen.getByRole('button', { name: /^Show all \d+ lines$/ });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(example.className).toContain('overflow-y-hidden');
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'Show less' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(example.className).not.toContain('overflow-y-hidden');
    // The whole text was in the page the whole time.
    expect(JSON.parse(example.textContent as string)).toEqual(items);
  });

  it('does not offer Show all for a short example', async () => {
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    await screen.findByLabelText('Example: Two pets');
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });
});

describe('"on this page"', () => {
  it('lists the parts of an endpoint, with each response, and scrolls to one', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    const list = within(await outline());
    expect(list.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Authentication',
      'Parameters',
      'Responses',
      '200',
      'default',
    ]);
    // The first part is marked as the current one.
    expect(list.getByRole('button', { name: 'Authentication' }).getAttribute('aria-current')).toBe(
      'location',
    );
    scrollIntoView.mockClear();
    fireEvent.click(list.getByRole('button', { name: '200' }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('lists the parts of the overview and follows the page when another endpoint opens', async () => {
    renderAt(REFERENCE);
    const overview = within(await outline());
    expect(overview.getByRole('button', { name: 'Servers' })).toBeTruthy();
    expect(overview.getByRole('button', { name: 'Endpoints' })).toBeTruthy();

    fireEvent.click(within(nav()).getByRole('button', { name: /^pets/ }));
    fireEvent.click(within(nav()).getByRole('button', { name: /Add a pet/ }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('navigation', { name: 'On this page' })).getByRole('button', {
          name: 'Request body',
        }),
      ).toBeTruthy(),
    );
  });
});

describe('the endpoint list', () => {
  it('lets a path break only after a slash, so a name is never split', async () => {
    renderAt(REFERENCE);
    await screen.findByRole('heading', { name: /Pet Store/ });
    fireEvent.click(within(nav()).getByRole('button', { name: /^pets/ }));
    const button = within(nav()).getByRole('button', { name: /GET\s*\/pets\/\{id\}/ });
    expect(button.querySelectorAll('wbr').length).toBe(2);
    // The text is the path exactly: only the break hints were added.
    expect(button.textContent).toContain('/pets/{id}');
  });

  it('marks the open endpoint', async () => {
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('POST /pets')}`);
    await screen.findByRole('article', { name: 'POST /pets' });
    // The group of the open endpoint is already open.
    expect(
      within(nav())
        .getByRole('button', { name: /Add a pet/ })
        .getAttribute('aria-current'),
    ).toBe('page');
  });
});

describe('on smaller screens', () => {
  it('folds the list away on a phone, and closes it again after choosing something', async () => {
    screenWidth(390);
    renderAt(REFERENCE);
    await screen.findByRole('heading', { name: /Pet Store/ });
    expect(screen.queryByRole('navigation', { name: 'API reference' })).toBeNull();

    const toggle = screen.getByRole('button', { name: /Browse endpoints and schemas/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(within(nav()).getByRole('button', { name: /^pets/ }));
    fireEvent.click(within(nav()).getByRole('button', { name: /Add a pet/ }));
    expect(await screen.findByRole('article', { name: 'POST /pets' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'API reference' })).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps "on this page" inside the content, folded, when there is no room beside it', async () => {
    screenWidth(1100);
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    await screen.findByRole('article');
    // The list is a column on this width, so the content holds the folded "on this page".
    expect(screen.getByRole('navigation', { name: 'API reference' })).toBeTruthy();
    const summary = await screen.findByText('On this page', { selector: 'summary' });
    expect(summary.closest('details')).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Contents' })).toBeNull();
  });

  it('shows three columns on a wide screen: list, content and "on this page"', async () => {
    screenWidth(1600);
    renderAt(`${REFERENCE}&view=op&op=${encodeURIComponent('GET /pets')}`);
    await screen.findByRole('article');
    expect(screen.getByRole('navigation', { name: 'API reference' })).toBeTruthy();
    expect(await screen.findByRole('complementary', { name: 'Contents' })).toBeTruthy();
  });
});
