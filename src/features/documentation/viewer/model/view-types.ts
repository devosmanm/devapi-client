// What the viewer shows. Everything here is plain data built from an untrusted document: strings
// are shortened, nothing is HTML, and every field can be absent.

export type SchemaView = {
  /** Set when the schema came from "#/components/schemas/<ref>". */
  ref?: string;
  /** True when the schema is only named here (a cycle or too deep): the UI links to it instead. */
  linked?: boolean;
  /** For example "string", "array of Pet", "object", "one of", "any". */
  type: string;
  format?: string;
  description?: string;
  nullable?: boolean;
  deprecated?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  enumValues?: string[];
  defaultValue?: string;
  example?: string;
  constraints: string[];
  properties?: { name: string; required: boolean; schema: SchemaView }[];
  propertiesCut?: number;
  items?: SchemaView;
  variants?: { kind: 'allOf' | 'oneOf' | 'anyOf'; schemas: SchemaView[] };
  additionalProperties?: SchemaView | 'any';
  /** A note about something that could not be shown (external reference, too large, ...). */
  note?: string;
};

export type ExampleView = {
  label: string;
  /** Text to show. For JSON values this is pretty-printed JSON. */
  text: string;
  clipped: boolean;
  /** "provided" came from the document; "generated" was made from the schema. */
  kind: 'provided' | 'generated';
  note?: string;
};

export type MediaTypeView = {
  contentType: string;
  schema?: SchemaView;
  examples: ExampleView[];
};

export type ParameterView = {
  name: string;
  in: string;
  required: boolean;
  deprecated: boolean;
  description?: string;
  schema?: SchemaView;
  examples: ExampleView[];
  note?: string;
};

export type HeaderView = {
  name: string;
  description?: string;
  required: boolean;
  schema?: SchemaView;
};

export type ResponseView = {
  status: string;
  description?: string;
  headers: HeaderView[];
  content: MediaTypeView[];
  note?: string;
};

export type SecuritySchemeView = {
  name: string;
  type: string;
  /** A short sentence such as "HTTP bearer (JWT)". */
  summary: string;
  description?: string;
  details: string[];
};

export type SecurityRequirementView = {
  /** One alternative: all of these schemes together. Empty means "no authentication". */
  schemes: { name: string; scopes: string[]; scheme?: SecuritySchemeView }[];
};

export type SecurityView = {
  /** False when neither the operation nor the document says anything about security. */
  declared: boolean;
  /** Any one of these alternatives is enough. */
  alternatives: SecurityRequirementView[];
};

export type OperationSummary = {
  /** "GET /pets/{id}": unique within a document. */
  id: string;
  method: string;
  path: string;
  summary?: string;
  operationId?: string;
  tags: string[];
  deprecated: boolean;
  /** Lower-case text the search looks in. */
  searchText: string;
};

export type OperationDetail = OperationSummary & {
  description?: string;
  externalDocs?: { url: string; description?: string };
  parameters: ParameterView[];
  requestBody?: {
    description?: string;
    required: boolean;
    content: MediaTypeView[];
    note?: string;
  };
  responses: ResponseView[];
  security: SecurityView;
  servers: { url: string; description?: string }[];
};

export type TagView = {
  name: string;
  description?: string;
  externalDocs?: { url: string; description?: string };
  operationIds: string[];
};

export type InfoView = {
  title: string;
  version?: string;
  summary?: string;
  description?: string;
  termsOfService?: string;
  contact?: { name?: string; email?: string; url?: string };
  license?: { name?: string; url?: string };
};

export type SpecView = {
  openapiVersion?: string;
  info: InfoView;
  servers: { url: string; description?: string }[];
  tags: TagView[];
  operations: OperationSummary[];
  schemaNames: string[];
  securitySchemes: SecuritySchemeView[];
  externalDocs?: { url: string; description?: string };
  /** Things in the document that could not be shown, in plain words. */
  notes: string[];
  getOperation: (id: string) => OperationDetail | undefined;
  getSchema: (name: string) => SchemaView | undefined;
};
