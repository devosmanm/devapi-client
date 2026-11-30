import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../../app/providers';
import { mockApi, SESSION } from '../../../test/render-app';
import { RequireAuth } from '../../auth';
import { documentationRoutes } from '../index';
import { SafeLink, SafeText } from './components/SafeText';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';
const DOC = `${WS}/documentation`;

// Every kind of thing a hostile specification might try, put into every place text can go.
const MARKUP =
  '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script><svg onload="window.__pwned=1"></svg>' +
  '<iframe src="javascript:window.__pwned=1"></iframe><a href="javascript:window.__pwned=1">click</a>' +
  '<style>body{display:none}</style><form action="https://evil.test"><input name=x></form>';
const SCRIPT_URL = 'javascript:window.__pwned=1';
const DATA_URL = 'data:text/html,<script>window.__pwned=1</script>';

const HOSTILE = {
  openapi: '3.1.0',
  info: {
    title: `Title ${MARKUP}`,
    version: `1 ${MARKUP}`,
    summary: `Summary ${MARKUP}`,
    description: `Description ${MARKUP}\n\n[click me](${SCRIPT_URL})\n\n![pixel](https://evil.test/pixel.png)\n\n<b>bold</b>`,
    termsOfService: SCRIPT_URL,
    contact: { name: MARKUP, email: MARKUP, url: SCRIPT_URL },
    license: { name: MARKUP, url: DATA_URL },
  },
  externalDocs: { url: SCRIPT_URL, description: MARKUP },
  servers: [{ url: `https://x.test/${MARKUP}`, description: MARKUP }],
  tags: [{ name: `tag ${MARKUP}`, description: MARKUP, externalDocs: { url: SCRIPT_URL } }],
  security: [{ [`scheme ${MARKUP}`]: [`scope ${MARKUP}`] }],
  paths: {
    [`/path/${MARKUP}`]: {
      get: {
        tags: [`tag ${MARKUP}`],
        summary: `Summary ${MARKUP}`,
        description: `Operation ${MARKUP}\n\n[x](${SCRIPT_URL})`,
        operationId: MARKUP,
        externalDocs: { url: SCRIPT_URL, description: MARKUP },
        servers: [{ url: MARKUP, description: MARKUP }],
        parameters: [
          {
            name: MARKUP,
            in: MARKUP,
            description: MARKUP,
            schema: {
              type: 'string',
              enum: [MARKUP, SCRIPT_URL],
              default: MARKUP,
              description: MARKUP,
              pattern: MARKUP,
            },
            example: MARKUP,
            examples: { bad: { summary: MARKUP, value: { html: MARKUP } } },
          },
        ],
        requestBody: {
          description: MARKUP,
          content: {
            [`text/html ${MARKUP}`]: {
              schema: {
                type: 'object',
                properties: { [MARKUP]: { type: 'string', description: MARKUP, example: MARKUP } },
              },
              examples: {
                a: { summary: MARKUP, value: MARKUP },
                b: { externalValue: 'http://127.0.0.1:9/never' },
                c: { $ref: 'https://evil.test/example.json' },
              },
            },
          },
        },
        responses: {
          [`200`]: {
            description: MARKUP,
            headers: { [MARKUP]: { description: MARKUP, schema: { type: 'string' } } },
            content: {
              'application/json': {
                schema: { $ref: 'https://evil.test/schema.json' },
                example: { onclick: SCRIPT_URL, html: MARKUP },
              },
            },
          },
          [MARKUP]: { description: MARKUP },
        },
        security: [{ [`scheme ${MARKUP}`]: [MARKUP] }],
      },
    },
  },
  components: {
    securitySchemes: {
      [`scheme ${MARKUP}`]: {
        type: 'oauth2',
        description: MARKUP,
        flows: {
          implicit: {
            authorizationUrl: SCRIPT_URL,
            tokenUrl: DATA_URL,
            scopes: { [MARKUP]: MARKUP },
          },
        },
      },
    },
    schemas: {
      [`Schema${MARKUP}`]: {
        type: 'object',
        description: MARKUP,
        required: [MARKUP],
        properties: {
          [MARKUP]: {
            type: [MARKUP],
            format: MARKUP,
            description: MARKUP,
            enum: [MARKUP],
            default: MARKUP,
            example: MARKUP,
            $ref: 'https://evil.test/s.json',
          },
        },
        additionalProperties: { description: MARKUP },
      },
    },
  },
} as const;

const SCHEMA_NAME = `Schema${MARKUP}`;
const OP_ID = `GET /path/${MARKUP}`;

function renderAt(route: string, document: unknown) {
  const calls = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${DOC}/p1`]: {
      body: {
        data: {
          id: 'p1',
          name: 'Pets',
          description: null,
          revisions: [
            {
              id: 'r1',
              version: 1,
              openapiVersion: '3.1.0',
              title: 'T',
              sourceFormat: 'json',
              sizeBytes: 10,
              createdAt: '2026-03-01T10:00:00.000Z',
            },
          ],
          createdAt: '2026-03-01T10:00:00.000Z',
          updatedAt: '2026-03-01T10:00:00.000Z',
        },
      },
    },
    [`GET ${DOC}/p1/export?format=json&version=1`]: { body: document },
  }).calls;
  const router = createMemoryRouter([{ element: <RequireAuth />, children: documentationRoutes }], {
    initialEntries: [route],
  });
  const view = render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, calls };
}
const url = (extra: string) => `/documentation/p1/reference?version=1&${extra}`;

const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'action',
  'formaction',
  'xlink:href',
  'data',
  'poster',
  'srcset',
  'cite',
  'background',
  'ping',
  'codebase',
]);

/** Everything that would make a page run or fetch something from markup it was given. */
function assertNothingActive(container: HTMLElement) {
  expect((window as unknown as Record<string, unknown>)['__pwned']).toBeUndefined();
  // No element that can load, run or submit anything was created from the document's text.
  for (const tag of [
    'img',
    'script',
    'iframe',
    'svg',
    'style',
    'object',
    'embed',
    'form',
    'input[name=x]',
    'link',
    'meta',
    'base',
    'video',
    'audio',
    'source',
    'picture',
    'b',
  ]) {
    // The page's own search box is an input; the hostile one is named "x".
    expect(container.querySelectorAll(tag).length, tag).toBe(0);
  }
  for (const element of Array.from(container.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      expect(attribute.name.startsWith('on'), `${element.tagName} ${attribute.name}`).toBe(false);
      // Attributes that hold an address must never hold a script or data address. (Text such as an
      // aria-label may contain the word: it is a label, not an address.)
      if (URL_ATTRIBUTES.has(attribute.name)) {
        const value = attribute.value.trim().toLowerCase();
        for (const scheme of ['javascript:', 'data:', 'vbscript:']) {
          expect(value.startsWith(scheme), `${element.tagName} ${attribute.name}`).toBe(false);
        }
      }
      expect(
        attribute.name === 'style' ||
          attribute.name === 'srcdoc' ||
          attribute.name === 'formaction',
        attribute.name,
      ).toBe(false);
    }
  }
  // Every address that is clickable is a plain http(s) link that opens safely.
  for (const link of Array.from(container.querySelectorAll('a[href]'))) {
    const href = link.getAttribute('href') as string;
    if (link.getAttribute('target') === '_blank') {
      expect(href).toMatch(/^https?:\/\//);
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.getAttribute('rel')).toContain('noreferrer');
    } else {
      expect(href.startsWith('/')).toBe(true); // our own internal routes
    }
  }
}

describe('hostile specifications: nothing from the text runs, loads or is clickable', () => {
  it('overview', async () => {
    const { container } = renderAt(url(''), HOSTILE);
    const title = await screen.findByRole('heading', { level: 1 });
    // The markup is on the screen as characters, which is how we know it was not interpreted.
    expect(title.textContent).toContain('<img src=x onerror="window.__pwned=1">');
    expect(screen.getByText(/Description <img src=x/)).toBeTruthy();
    expect(screen.getByText('[click me](javascript:window.__pwned=1)')).toBeTruthy(); // markdown is not interpreted
    expect(screen.getByText('<b>bold</b>')).toBeTruthy();
    assertNothingActive(container);
  });

  it('an endpoint, with parameters, a request body, responses and authentication', async () => {
    const { container } = renderAt(url(`view=op&op=${encodeURIComponent(OP_ID)}`), HOSTILE);
    await screen.findByRole('article');
    const article = within(screen.getByRole('article'));
    expect(article.getAllByText(/<script>window.__pwned=1<\/script>/).length).toBeGreaterThan(3);
    expect(
      article.getByText('This example is stored outside the document, so it is not shown.'),
    ).toBeTruthy();
    expect(
      article.getByText(/could not be loaded \(reference not found, or outside this document\)/),
    ).toBeTruthy();
    assertNothingActive(container);
  });

  it('the "on this page" list, the property tables and Copy show hostile text only as text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    try {
      const { container } = renderAt(url(`view=op&op=${encodeURIComponent(OP_ID)}`), HOSTILE);
      await screen.findByRole('article');
      // A response status written as markup is a label in the list, as characters.
      const list = await screen.findByRole('navigation', { name: 'On this page' });
      expect(list.textContent).toContain('<img src=x onerror="window.__pwned=1">');
      expect(list.querySelector('img, script, svg, iframe')).toBeNull();
      // Copy hands over the example's text and does nothing else with it.
      const copyButtons = within(screen.getByRole('article')).getAllByRole('button', {
        name: 'Copy',
      });
      expect(copyButtons.length).toBeGreaterThan(0);
      fireEvent.click(copyButtons[0] as HTMLElement);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(typeof writeText.mock.calls[0]?.[0]).toBe('string');
      assertNothingActive(container);
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('a schema', async () => {
    const { container } = renderAt(
      url(`view=schema&schema=${encodeURIComponent(SCHEMA_NAME)}`),
      HOSTILE,
    );
    await screen.findByRole('heading', { name: /Schema Schema/ });
    expect(screen.getAllByText(/<img src=x onerror/).length).toBeGreaterThan(2);
    assertNothingActive(container);
  });

  it('the authentication page', async () => {
    const { container } = renderAt(url('view=auth'), HOSTILE);
    await screen.findByRole('heading', { name: 'Authentication' });
    expect(screen.getAllByText(/authorizationUrl: javascript:window.__pwned=1/).length).toBe(1); // shown as text
    assertNothingActive(container);
  });

  it('the side list, tag groups and search results', async () => {
    const { container } = renderAt(url(''), HOSTILE);
    await screen.findByRole('heading', { level: 1 });
    const nav = within(screen.getByRole('navigation', { name: 'API reference' }));
    fireEvent.click(nav.getAllByRole('button', { name: /^tag / })[0]!);
    fireEvent.click(fireEventTarget(nav.getByRole('button', { name: /Schemas/ })));
    fireEvent.change(screen.getByLabelText('Search the documentation'), {
      target: { value: 'img' },
    });
    expect(nav.getByRole('status').textContent).toMatch(/match/);
    assertNothingActive(container);
  });

  it('only plain http and https addresses are ever links', async () => {
    const { container } = renderAt(url(''), {
      ...HOSTILE,
      info: {
        ...HOSTILE.info,
        termsOfService: 'https://example.com/terms',
        license: { name: 'MIT', url: 'https://example.com/license' },
      },
    });
    await screen.findByRole('heading', { level: 1 });
    const links = Array.from(container.querySelectorAll('a[target="_blank"]')).map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toEqual(['https://example.com/license', 'https://example.com/terms']);
    // The hostile ones are shown, as text.
    expect(screen.getAllByText(SCRIPT_URL).length).toBeGreaterThan(0);
  });

  it('never loads anything from outside: only the project and its document are fetched', async () => {
    const fetchSpy = vi.fn();
    const { calls } = renderAt(url(`view=op&op=${encodeURIComponent(OP_ID)}`), HOSTILE);
    vi.stubGlobal('XMLHttpRequest', fetchSpy);
    await screen.findByRole('article');
    expect(calls.map((call) => call.path).sort()).toEqual(
      ['/api/v1/auth/me', `${DOC}/p1`, `${DOC}/p1/export?format=json&version=1`].sort(),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('has no way to send a request to the documented API', async () => {
    renderAt(url(`view=op&op=${encodeURIComponent(OP_ID)}`), HOSTILE);
    await screen.findByRole('article');
    expect(screen.queryByRole('button', { name: /try|send|execute|run|call/i })).toBeNull();
    expect(document.querySelector('form')).toBeNull();
    expect(screen.queryByRole('textbox', { name: /body|token|api key/i })).toBeNull();
  });
});

// A helper to keep the click above readable.
const fireEventTarget = <T extends Element>(element: T) => element;

describe('the two components that show document text', () => {
  it('SafeText shows markup as characters and keeps paragraphs apart', () => {
    const { container } = render(<SafeText text={`one ${MARKUP}\n\ntwo\nlines`} />);
    expect(container.querySelectorAll('p')).toHaveLength(2);
    expect(container.textContent).toContain('<img src=x onerror=');
    expect(container.querySelector('img, script, iframe, svg, style, form, a')).toBeNull();
  });

  it('SafeLink links only http and https, and shows everything else as text', () => {
    const { container } = render(
      <div>
        <SafeLink url="https://example.com/a">good</SafeLink>
        <SafeLink url={SCRIPT_URL}>bad1</SafeLink>
        <SafeLink url={DATA_URL}>bad2</SafeLink>
        <SafeLink url="//evil.test">bad3</SafeLink>
        <SafeLink url="https://user:pw@example.com">bad4</SafeLink>
        <SafeLink url={undefined}>nothing</SafeLink>
      </div>,
    );
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect(links[0]!.getAttribute('target')).toBe('_blank');
    expect(container.textContent).toContain('bad1bad2bad3bad4');
    expect(container.textContent).not.toContain('nothing');
  });
});
