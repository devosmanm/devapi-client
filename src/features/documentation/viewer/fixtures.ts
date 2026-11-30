// A small but varied OpenAPI 3.1 document used by the viewer's tests.

export const PETSTORE = {
  openapi: '3.1.0',
  info: {
    title: 'Pet Store',
    version: '2.1.0',
    summary: 'Pets and their owners',
    description: 'First paragraph about the API.\n\nSecond paragraph with a line\nbreak.',
    termsOfService: 'https://example.com/terms',
    contact: { name: 'API team', email: 'api@example.com', url: 'https://example.com/support' },
    license: { name: 'MIT', url: 'https://example.com/license' },
  },
  servers: [
    { url: 'https://api.example.com/v2', description: 'Production' },
    { url: 'https://staging.example.com/v2' },
  ],
  tags: [
    { name: 'pets', description: 'Everything about pets' },
    { name: 'owners', description: 'People who own pets' },
  ],
  security: [{ apiKey: [] }],
  paths: {
    '/pets': {
      parameters: [
        { name: 'trace', in: 'header', description: 'Trace id', schema: { type: 'string' } },
      ],
      get: {
        tags: ['pets'],
        summary: 'List pets',
        operationId: 'listPets',
        description: 'Returns every pet.',
        parameters: [
          {
            name: 'limit',
            in: 'query',
            description: 'How many',
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            example: 10,
          },
          { $ref: '#/components/parameters/Cursor' },
        ],
        responses: {
          default: {
            description: 'Unexpected error',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          '200': {
            description: 'A list of pets',
            headers: { 'X-Next': { description: 'Next page token', schema: { type: 'string' } } },
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Pet' } },
                examples: {
                  two: {
                    summary: 'Two pets',
                    value: [
                      { id: 1, name: 'Rex' },
                      { id: 2, name: 'Tom' },
                    ],
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['pets'],
        summary: 'Add a pet',
        security: [{ oauth: ['write:pets'] }, { apiKey: [] }],
        requestBody: {
          required: true,
          description: 'The pet to add',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/NewPet' } } },
        },
        responses: {
          '201': {
            description: 'Created',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } },
          },
          '404': { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/pets/{id}': {
      get: {
        tags: ['pets', 'owners'],
        summary: 'Get a pet',
        parameters: [{ name: 'id', in: 'path', schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': {
            description: 'The pet',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } },
          },
        },
      },
      delete: {
        tags: ['pets'],
        summary: 'Remove a pet',
        deprecated: true,
        security: [],
        responses: { '204': { description: 'Gone' } },
      },
    },
    '/health': {
      get: {
        summary: 'Health check',
        responses: { '200': { description: 'ok', content: { 'text/plain': { example: 'OK' } } } },
      },
    },
  },
  webhooks: { petAdded: { post: { responses: {} } } },
  components: {
    securitySchemes: {
      apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key', description: 'Your key' },
      oauth: {
        type: 'oauth2',
        flows: {
          authorizationCode: {
            authorizationUrl: 'https://auth.example.com/authorize',
            tokenUrl: 'https://auth.example.com/token',
            scopes: { 'write:pets': 'Modify pets', 'read:pets': 'Read pets' },
          },
        },
      },
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    parameters: {
      Cursor: {
        name: 'cursor',
        in: 'query',
        description: 'Page cursor',
        schema: { type: 'string' },
      },
    },
    responses: {
      NotFound: {
        description: 'No such pet',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
    },
    schemas: {
      Error: {
        type: 'object',
        required: ['message'],
        properties: {
          code: { type: 'integer' },
          message: { type: 'string', description: 'What went wrong' },
        },
      },
      NewPet: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 80, example: 'Rex' },
          tag: { type: ['string', 'null'] },
          kind: { type: 'string', enum: ['dog', 'cat', 'fish'] },
        },
      },
      Pet: {
        allOf: [
          { $ref: '#/components/schemas/NewPet' },
          {
            type: 'object',
            required: ['id'],
            properties: {
              id: { type: 'integer', format: 'int64', readOnly: true },
              owner: { $ref: '#/components/schemas/Owner' },
            },
          },
        ],
      },
      Owner: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          pets: { type: 'array', items: { $ref: '#/components/schemas/Pet' } },
          friend: { $ref: '#/components/schemas/Owner' },
        },
      },
      Shape: {
        oneOf: [
          { type: 'object', properties: { radius: { type: 'number' } } },
          { type: 'object', properties: { side: { type: 'number' } } },
        ],
      },
    },
  },
} as const;
