import { describe, expect, it, vi } from 'vitest';
import { PETSTORE } from '../fixtures';
import { sampleFromSchema } from './examples';
import { componentName, resolve } from './refs';
import { MAX_SCHEMA_NODES, viewSchema } from './schema-view';
import { createSpecView, MAX_OPERATIONS, UNTAGGED } from './spec-view';
import { clip, safeHttpUrl } from './text';

const view = (document: unknown = PETSTORE) => {
  const result = createSpecView(document);
  if (!result) throw new Error('expected a view');
  return result;
};
const detail = (id: string, document: unknown = PETSTORE) => {
  const found = view(document).getOperation(id);
  if (!found) throw new Error(`no operation ${id}`);
  return found;
};
const withPaths = (paths: unknown, extra: Record<string, unknown> = {}) => ({
  openapi: '3.1.0',
  info: { title: 'T', version: '1' },
  paths,
  ...extra,
});

describe('the overview', () => {
  it('reads the info, servers and version', () => {
    const v = view();
    expect(v.openapiVersion).toBe('3.1.0');
    expect(v.info).toMatchObject({
      title: 'Pet Store',
      version: '2.1.0',
      summary: 'Pets and their owners',
      contact: { email: 'api@example.com' },
      license: { name: 'MIT' },
    });
    expect(v.servers).toEqual([
      { url: 'https://api.example.com/v2', description: 'Production' },
      { url: 'https://staging.example.com/v2' },
    ]);
  });

  it('groups endpoints by tag: declared tags first, then others, then Untagged', () => {
    const v = view();
    expect(v.tags.map((t) => t.name)).toEqual(['pets', 'owners', UNTAGGED]);
    expect(v.tags[0]).toMatchObject({ description: 'Everything about pets' });
    expect(v.tags[0]!.operationIds).toEqual([
      'GET /pets',
      'POST /pets',
      'GET /pets/{id}',
      'DELETE /pets/{id}',
    ]);
    // An endpoint with two tags appears under both.
    expect(v.tags[1]!.operationIds).toEqual(['GET /pets/{id}']);
    expect(v.tags[2]!.operationIds).toEqual(['GET /health']);
  });

  it('lists a tag that is used but not declared, after the declared ones', () => {
    const v = view(
      withPaths(
        { '/a': { get: { tags: ['zeta'] } }, '/b': { get: { tags: ['alpha'] } } },
        { tags: [{ name: 'alpha' }] },
      ),
    );
    expect(v.tags.map((t) => t.name)).toEqual(['alpha', 'zeta']);
  });

  it('indexes every operation with what the search needs', () => {
    const v = view();
    expect(v.operations).toHaveLength(5);
    const first = v.operations[0]!;
    expect(first).toMatchObject({
      id: 'GET /pets',
      method: 'GET',
      path: '/pets',
      summary: 'List pets',
      operationId: 'listPets',
      deprecated: false,
    });
    expect(first.searchText).toContain('listpets');
    expect(v.operations.find((o) => o.id === 'DELETE /pets/{id}')!.deprecated).toBe(true);
  });

  it('lists schema names, security schemes, and says what it leaves out', () => {
    const v = view();
    expect(v.schemaNames).toEqual(['Error', 'NewPet', 'Pet', 'Owner', 'Shape']);
    expect(v.securitySchemes.map((s) => s.name)).toEqual(['apiKey', 'oauth', 'bearerAuth']);
    expect(v.notes).toContain('Webhooks are in the document but are not shown here.');
  });
});

describe('one operation', () => {
  it('merges path-level and operation parameters, resolving references', () => {
    const op = detail('GET /pets');
    expect(op.parameters.map((p) => `${p.in}:${p.name}`)).toEqual([
      'header:trace',
      'query:limit',
      'query:cursor',
    ]);
    const limit = op.parameters.find((p) => p.name === 'limit')!;
    expect(limit.schema).toMatchObject({
      type: 'integer',
      constraints: ['minimum: 1', 'maximum: 100'],
      defaultValue: '20',
    });
    expect(limit.examples.map((e) => e.text)).toEqual(['10']);
    expect(op.parameters.find((p) => p.name === 'cursor')!.description).toBe('Page cursor');
  });

  it('lets an operation parameter replace a path-level one with the same name and place', () => {
    const document = withPaths({
      '/a': {
        parameters: [{ name: 'q', in: 'query', description: 'from the path' }],
        get: {
          parameters: [{ name: 'q', in: 'query', description: 'from the operation' }],
          responses: {},
        },
      },
    });
    const op = detail('GET /a', document);
    expect(op.parameters).toHaveLength(1);
    expect(op.parameters[0]!.description).toBe('from the operation');
  });

  it('treats a path parameter as required', () => {
    expect(detail('GET /pets/{id}').parameters[0]).toMatchObject({
      name: 'id',
      in: 'path',
      required: true,
    });
  });

  it('shows the request body with its schema and a generated example', () => {
    const body = detail('POST /pets').requestBody!;
    expect(body).toMatchObject({ required: true, description: 'The pet to add' });
    const json = body.content[0]!;
    expect(json.contentType).toBe('application/json');
    expect(json.schema!.ref).toBe('NewPet');
    expect(json.examples).toHaveLength(1);
    expect(json.examples[0]).toMatchObject({
      kind: 'generated',
      label: 'Generated from the schema',
    });
    expect(JSON.parse(json.examples[0]!.text)).toEqual({ name: 'Rex', tag: 'string', kind: 'dog' });
  });

  it('shows the examples the document gives instead of generating one', () => {
    const ok = detail('GET /pets').responses.find((r) => r.status === '200')!;
    const example = ok.content[0]!.examples[0]!;
    expect(example).toMatchObject({ kind: 'provided', label: 'Two pets' });
    expect(JSON.parse(example.text)).toEqual([
      { id: 1, name: 'Rex' },
      { id: 2, name: 'Tom' },
    ]);
    // A plain-text example is shown as the text it is.
    expect(detail('GET /health').responses[0]!.content[0]!.examples[0]!.text).toBe('OK');
  });

  it('orders responses by status, with "default" last, and resolves response references', () => {
    expect(detail('GET /pets').responses.map((r) => r.status)).toEqual(['200', 'default']);
    const post = detail('POST /pets');
    expect(post.responses.map((r) => r.status)).toEqual(['201', '404']);
    expect(post.responses[1]).toMatchObject({ description: 'No such pet' });
    expect(detail('GET /pets').responses[0]!.headers).toEqual([
      {
        name: 'X-Next',
        required: false,
        description: 'Next page token',
        schema: expect.objectContaining({ type: 'string' }),
      },
    ]);
  });

  it('reads authentication: the document default, the operation\'s own, and "none"', () => {
    // From the document.
    expect(detail('GET /pets').security).toMatchObject({
      declared: true,
      alternatives: [
        {
          schemes: [
            { name: 'apiKey', scheme: { summary: 'API key in the header named X-API-Key' } },
          ],
        },
      ],
    });
    // The operation's own, with scopes and alternatives.
    const post = detail('POST /pets').security;
    expect(post.alternatives).toHaveLength(2);
    expect(post.alternatives[0]!.schemes[0]).toMatchObject({
      name: 'oauth',
      scopes: ['write:pets'],
      scheme: { summary: 'OAuth 2.0' },
    });
    // Explicitly none.
    expect(detail('DELETE /pets/{id}').security).toEqual({ declared: true, alternatives: [] });
    // Nothing said anywhere.
    expect(detail('GET /a', withPaths({ '/a': { get: {} } })).security).toEqual({
      declared: false,
      alternatives: [],
    });
  });

  it('describes each kind of security scheme in words', () => {
    const [apiKey, oauth, bearer] = view().securitySchemes;
    expect(apiKey!.description).toBe('Your key');
    expect(oauth!.details).toEqual(
      expect.arrayContaining([
        'Flow: authorizationCode',
        'authorizationUrl: https://auth.example.com/authorize',
        'Scope write:pets: Modify pets',
      ]),
    );
    expect(bearer!.summary).toBe('HTTP bearer (JWT)');
  });

  it('returns nothing for an unknown operation or schema', () => {
    expect(view().getOperation('GET /nope')).toBeUndefined();
    expect(view().getSchema('Nope')).toBeUndefined();
  });
});

describe('schemas', () => {
  const schema = (name: string) => view().getSchema(name)!;

  it('shows properties, required flags, constraints, formats and enums', () => {
    const pet = schema('NewPet');
    expect(pet.type).toBe('object');
    expect(pet.properties!.map((p) => [p.name, p.required])).toEqual([
      ['name', true],
      ['tag', false],
      ['kind', false],
    ]);
    expect(pet.properties![0]!.schema).toMatchObject({
      type: 'string',
      constraints: ['min length: 1', 'max length: 80'],
      example: '"Rex"',
    });
    expect(pet.properties![1]!.schema).toMatchObject({ type: 'string', nullable: true });
    expect(pet.properties![2]!.schema.enumValues).toEqual(['"dog"', '"cat"', '"fish"']);
  });

  it('shows composition, and expands references up to the point of a cycle', () => {
    const pet = schema('Pet');
    expect(pet.type).toBe('all of');
    expect(pet.variants!.schemas).toHaveLength(2);
    const owner = pet.variants!.schemas[1]!.properties!.find((p) => p.name === 'owner')!.schema;
    expect(owner.ref).toBe('Owner');
    // Owner -> pets -> Pet is a cycle back to where we started: it is named and linked, not expanded forever.
    const pets = owner.properties!.find((p) => p.name === 'pets')!.schema;
    expect(pets.type).toBe('array of Pet');
    expect(JSON.stringify(pets)).toContain('"linked":true');
  });

  it('names a schema that refers to itself instead of expanding it', () => {
    const friend = schema('Owner').properties!.find((p) => p.name === 'friend')!.schema;
    expect(friend).toMatchObject({ ref: 'Owner', linked: true });
  });

  it('shows oneOf', () => {
    const shape = schema('Shape');
    expect(shape.type).toBe('one of');
    expect(shape.variants!.kind).toBe('oneOf');
  });

  it('understands nullable in both OpenAPI 3.0 and 3.1 styles, and additionalProperties', () => {
    const doc = {
      type: 'object',
      additionalProperties: { type: 'integer' },
      properties: {
        a: { type: 'string', nullable: true },
        b: { type: ['integer', 'null'] },
        c: true,
      },
    };
    const s = viewSchema({}, doc);
    expect(s.additionalProperties).toMatchObject({ type: 'integer' });
    expect(s.properties![0]!.schema.nullable).toBe(true);
    expect(s.properties![1]!.schema).toMatchObject({ type: 'integer', nullable: true });
    expect(s.properties![2]!.schema.type).toBe('any');
    expect(
      viewSchema({}, { type: 'object', additionalProperties: true }).additionalProperties,
    ).toBe('any');
  });
});

describe('references', () => {
  const doc = {
    components: {
      schemas: {
        A: { type: 'string' },
        'a/b c': { type: 'integer' },
        Loop1: { $ref: '#/components/schemas/Loop2' },
        Loop2: { $ref: '#/components/schemas/Loop1' },
        Chain: { $ref: '#/components/schemas/A' },
      },
    },
  };

  it('follows references inside the document, including a chain', () => {
    expect(resolve(doc, { $ref: '#/components/schemas/A' }, 'schemas')).toEqual({
      ok: true,
      value: { type: 'string' },
      name: 'A',
    });
    expect(resolve(doc, { $ref: '#/components/schemas/Chain' }, 'schemas')).toMatchObject({
      ok: true,
      value: { type: 'string' },
    });
    expect(resolve(doc, { type: 'x' }, 'schemas')).toMatchObject({
      ok: true,
      value: { type: 'x' },
      name: null,
    });
  });

  it('decodes escaped names', () => {
    expect(componentName('#/components/schemas/a~1b%20c', 'schemas')).toBe('a/b c');
    expect(resolve(doc, { $ref: '#/components/schemas/a~1b%20c' }, 'schemas')).toMatchObject({
      ok: true,
      value: { type: 'integer' },
    });
    expect(componentName('#/components/schemas/a/b', 'schemas')).toBeNull();
    expect(componentName('#/components/other/A', 'schemas')).toBeNull();
  });

  it('reports a reference that goes outside the document, and never loads it', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    for (const ref of [
      'https://169.254.169.254/latest',
      './other.yaml#/A',
      'http://evil.test/a.json',
      'file:///etc/passwd',
    ]) {
      expect(resolve(doc, { $ref: ref }, 'schemas')).toMatchObject({
        ok: false,
        reason: 'external',
      });
      const shown = viewSchema(doc, { $ref: ref });
      expect(shown.note).toMatch(/External reference, not loaded/);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('reports a missing reference and a circular one', () => {
    expect(resolve(doc, { $ref: '#/components/schemas/Nope' }, 'schemas')).toMatchObject({
      ok: false,
      reason: 'missing',
    });
    expect(resolve(doc, { $ref: '#/components/schemas/Loop1' }, 'schemas')).toMatchObject({
      ok: false,
      reason: 'cycle',
    });
    expect(viewSchema(doc, { $ref: '#/components/schemas/Nope' }).note).toMatch(
      /Reference not found/,
    );
    expect(viewSchema(doc, { $ref: '#/components/schemas/Loop1' }).note).toMatch(
      /Circular reference/,
    );
  });

  it('never reads from a prototype', () => {
    for (const ref of [
      '#/__proto__',
      '#/constructor',
      '#/components/schemas/__proto__',
      '#/components/schemas/constructor',
      '#/components/toString',
    ]) {
      expect(resolve(doc, { $ref: ref }, 'schemas').ok, ref).toBe(false);
    }
  });
});

describe('examples made from a schema', () => {
  const sample = (schema: unknown, document: unknown = {}) => sampleFromSchema(document, schema);

  it('uses what the schema says, then the type', () => {
    expect(sample({ type: 'string', example: 'given' })).toBe('given');
    expect(sample({ type: 'integer', default: 7 })).toBe(7);
    expect(sample({ enum: ['a', 'b'] })).toBe('a');
    expect(sample({ type: 'string', format: 'date-time' })).toBe('2024-01-01T00:00:00Z');
    expect(sample({ type: 'string', format: 'email' })).toBe('user@example.com');
    expect(sample({ type: 'boolean' })).toBe(true);
    expect(sample({ type: 'number' })).toBe(0);
    expect(sample({ type: 'array', items: { type: 'string' } })).toEqual(['string']);
    expect(sample({ oneOf: [{ type: 'integer' }, { type: 'string' }] })).toBe(0);
    expect(
      sample({
        allOf: [
          { type: 'object', properties: { a: { type: 'integer' } } },
          { type: 'object', properties: { b: { type: 'string' } } },
        ],
      }),
    ).toEqual({ a: 0, b: 'string' });
  });

  it('puts required properties first and stops at a cycle', () => {
    const document = {
      components: {
        schemas: {
          N: {
            type: 'object',
            properties: { next: { $ref: '#/components/schemas/N' }, id: { type: 'integer' } },
          },
        },
      },
    };
    expect(
      Object.keys(
        sample({ type: 'object', required: ['b'], properties: { a: {}, b: {} } }) as object,
      ),
    ).toEqual(['b', 'a']);
    const value = sample({ $ref: '#/components/schemas/N' }, document) as {
      next: unknown;
      id: number;
    };
    expect(value.id).toBe(0);
    expect(value.next).toBeNull(); // the cycle is cut where it comes back
  });

  it('stays small for a huge schema', () => {
    const props = Object.fromEntries(
      Array.from({ length: 500 }, (_, i) => [`p${i}`, { type: 'string' }]),
    );
    expect(Object.keys(sample({ type: 'object', properties: props }) as object)).toHaveLength(20);
  });
});

describe('malformed documents', () => {
  it('shows nothing for something that is not an object', () => {
    for (const value of [null, undefined, 42, 'text', [], true])
      expect(createSpecView(value), String(value)).toBeNull();
  });

  it('copes with every section being the wrong type', () => {
    const v = view({
      openapi: 5,
      info: 'x',
      servers: 'x',
      tags: 'x',
      paths: [],
      security: 'x',
      components: 'x',
      webhooks: 3,
      externalDocs: 1,
    });
    expect(v.info.title).toBe('Untitled API');
    expect(v.operations).toEqual([]);
    expect(v.tags).toEqual([]);
    expect(v.notes.join(' ')).toMatch(/"paths" section is not an object/);
  });

  it('skips entries that are not operations, and says how many', () => {
    const v = view(
      withPaths({
        '/a': 'nope',
        '/b': { get: 'nope', post: { summary: 'ok' } },
        '/c': null,
        '/d': [],
      }),
    );
    expect(v.operations.map((o) => o.id)).toEqual(['POST /b']);
    expect(v.notes.join(' ')).toMatch(/4 entries were skipped/);
  });

  it('copes with parameters, responses and bodies of the wrong shape', () => {
    const op = detail(
      'GET /a',
      withPaths({
        '/a': {
          get: {
            parameters: 'x',
            requestBody: 5,
            responses: { '200': 'nope', '404': { content: 'x', headers: 'x' }, weird: null },
            security: 'x',
            tags: [1, null, 'ok'],
          },
        },
      }),
    );
    expect(op.parameters).toEqual([]);
    expect(op.requestBody).toBeUndefined();
    expect(op.responses.map((r) => r.status).sort()).toEqual(['200', '404', 'weird']);
    expect(op.tags).toEqual(['ok']);
    expect(op.security).toEqual({ declared: false, alternatives: [] });
  });

  it('copes with unresolvable parameters, bodies and responses', () => {
    const op = detail(
      'POST /a',
      withPaths({
        '/a': {
          post: {
            parameters: [
              { $ref: '#/components/parameters/Nope' },
              { $ref: 'https://x.test/p.json' },
            ],
            requestBody: { $ref: '#/nope' },
            responses: { '200': { $ref: '#/nope' } },
          },
        },
      }),
    );
    expect(op.parameters).toHaveLength(2);
    expect(op.parameters[0]!.note).toMatch(/could not be loaded/);
    expect(op.requestBody!.note).toMatch(/could not be loaded/);
    expect(op.responses[0]!.note).toMatch(/could not be loaded/);
  });

  it('copes with a key named __proto__ or constructor', () => {
    const hostile = JSON.parse(
      '{"openapi":"3.1.0","info":{"title":"T"},"paths":{"__proto__":{"get":{}},"/ok":{"get":{"summary":"fine"},"__proto__":{"post":{}}}},"components":{"schemas":{"__proto__":{"type":"string"},"constructor":{"type":"integer"}}}}',
    );
    const v = view(hostile);
    expect(v.operations.map((o) => o.id)).toEqual(['GET /ok']);
    expect(v.schemaNames).toEqual(['constructor']);
    expect(v.getSchema('__proto__')).toBeUndefined();
    expect(({} as Record<string, unknown>)['get']).toBeUndefined();
  });

  it('shortens very long text and names', () => {
    const long = 'x'.repeat(50_000);
    const v = view(
      withPaths(
        {
          ['/' + long]: {
            get: {
              summary: long,
              description: long,
              tags: [long],
              responses: { '200': { description: long } },
            },
          },
        },
        { info: { title: long, description: long } },
      ),
    );
    expect(v.info.title.length).toBeLessThanOrEqual(300);
    expect(v.info.description!.length).toBeLessThanOrEqual(4000);
    const op = v.operations[0]!;
    expect(op.path.length).toBeLessThanOrEqual(300);
    expect(op.summary!.length).toBeLessThanOrEqual(300);
    expect(op.searchText.length).toBeLessThan(2000);
    expect(v.getOperation(op.id)!.description!.length).toBeLessThanOrEqual(4000);
  });

  it('limits the number of endpoints and says so', () => {
    const paths = Object.fromEntries(
      Array.from({ length: MAX_OPERATIONS + 50 }, (_, i) => [`/p${i}`, { get: {} }]),
    );
    const started = performance.now();
    const v = view(withPaths(paths));
    expect(v.operations).toHaveLength(MAX_OPERATIONS);
    expect(v.notes.join(' ')).toMatch(/Only the first 5000 endpoints/);
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it('survives a schema nested far beyond any stack, and a very wide one', () => {
    let deep: unknown = { type: 'string' };
    for (let i = 0; i < 20_000; i += 1) deep = { type: 'object', properties: { next: deep } };
    const shown = viewSchema({}, deep);
    expect(shown.type).toBe('object');
    let count = 0;
    const walk = (s: ReturnType<typeof viewSchema>) => {
      count += 1;
      s.properties?.forEach((p) => walk(p.schema));
    };
    walk(shown);
    expect(count).toBeLessThanOrEqual(MAX_SCHEMA_NODES + 1);

    const wide = viewSchema(
      {},
      {
        type: 'object',
        properties: Object.fromEntries(
          Array.from({ length: 1000 }, (_, i) => [`p${i}`, { type: 'string' }]),
        ),
      },
    );
    expect(wide.properties!.length).toBeLessThanOrEqual(100);
    expect(wide.propertiesCut).toBeGreaterThan(0);
  });

  it('survives enormous enums and example values', () => {
    const s = viewSchema(
      {},
      {
        type: 'string',
        enum: Array.from({ length: 5000 }, (_, i) => i),
        example: 'y'.repeat(100_000),
      },
    );
    expect(s.enumValues!.length).toBeLessThanOrEqual(31);
    expect(s.example!.length).toBeLessThanOrEqual(220);
  });
});

describe('safe text', () => {
  it('turns only plain http and https addresses into links', () => {
    expect(safeHttpUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(safeHttpUrl('http://example.com')).toBe('http://example.com/');
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:x',
      'file:///etc/passwd',
      'ftp://x.test',
      '//evil.test',
      '/relative',
      'https://user:pw@example.com',
      'not a url',
      '',
      42,
      null,
      undefined,
      'https://' + 'a'.repeat(3000),
    ]) {
      expect(safeHttpUrl(bad), String(bad)).toBeNull();
    }
  });

  it('shortens text without ever returning more than asked for', () => {
    expect(clip('abc', 10)).toEqual({ text: 'abc', clipped: false });
    expect(clip('abcdef', 3)).toEqual({ text: 'abc', clipped: true });
  });

  it('keeps hostile text as text in the model (rendering is checked in the component tests)', () => {
    const script = '<script>window.__pwned=1</script><img src=x onerror="window.__pwned=1">';
    const v = view(
      withPaths(
        { '/a': { get: { summary: script, description: script } } },
        { info: { title: script } },
      ),
    );
    expect(v.info.title).toBe(script);
    expect(v.operations[0]!.summary).toBe(script);
    expect((window as unknown as Record<string, unknown>)['__pwned']).toBeUndefined();
  });
});
