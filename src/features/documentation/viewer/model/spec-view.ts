import { examplesFor } from './examples';
import { resolve } from './refs';
import { viewSchema } from './schema-view';
import { arr, clip, entriesOf, isRecord, label, own, safeHttpUrl, str } from './text';
import type {
  HeaderView,
  InfoView,
  MediaTypeView,
  OperationDetail,
  OperationSummary,
  ParameterView,
  ResponseView,
  SecuritySchemeView,
  SecurityView,
  SpecView,
  TagView,
} from './view-types';

// Reads a stored OpenAPI document (untrusted, possibly malformed) into what the viewer shows.
// Nothing here throws on odd input: a part that cannot be read is skipped and listed in `notes`.

export const MAX_OPERATIONS = 5000;
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const;
export const UNTAGGED = 'Untagged';

const externalDocs = (value: unknown) => {
  const url = str(own(value, 'url'));
  if (!url) return undefined;
  const description = str(own(value, 'description'));
  return { url: label(url), ...(description ? { description: clip(description).text } : {}) };
};

const optional = <K extends string>(key: K, value: string | undefined) =>
  (value === undefined ? {} : { [key]: value }) as { [P in K]?: string };

export function createSpecView(document: unknown): SpecView | null {
  if (!isRecord(document)) return null;
  const notes: string[] = [];

  // ---- Overview ------------------------------------------------------------------------------
  const rawInfo = own(document, 'info');
  const info: InfoView = {
    title: label(own(rawInfo, 'title'), 'Untitled API'),
    ...optional('version', str(own(rawInfo, 'version')) && label(own(rawInfo, 'version'))),
    ...optional(
      'summary',
      str(own(rawInfo, 'summary')) && clip(str(own(rawInfo, 'summary')) as string).text,
    ),
    ...optional(
      'description',
      str(own(rawInfo, 'description')) && clip(str(own(rawInfo, 'description')) as string).text,
    ),
    ...optional(
      'termsOfService',
      str(own(rawInfo, 'termsOfService')) && label(own(rawInfo, 'termsOfService')),
    ),
  };
  const contact = own(rawInfo, 'contact');
  if (isRecord(contact)) {
    info.contact = {
      ...optional('name', str(own(contact, 'name')) && label(own(contact, 'name'))),
      ...optional('email', str(own(contact, 'email')) && label(own(contact, 'email'))),
      ...optional('url', str(own(contact, 'url')) && label(own(contact, 'url'))),
    };
  }
  const license = own(rawInfo, 'license');
  if (isRecord(license)) {
    info.license = {
      ...optional('name', str(own(license, 'name')) && label(own(license, 'name'))),
      ...optional('url', str(own(license, 'url')) && label(own(license, 'url'))),
    };
  }

  const serverList = (value: unknown) =>
    arr(value)
      .filter(isRecord)
      .slice(0, 20)
      .map((server) => ({
        url: label(own(server, 'url'), '/'),
        ...optional(
          'description',
          str(own(server, 'description')) &&
            clip(str(own(server, 'description')) as string, 500).text,
        ),
      }));
  const servers = serverList(own(document, 'servers'));

  // ---- Security schemes ----------------------------------------------------------------------
  const securitySchemes: SecuritySchemeView[] = entriesOf(
    own(own(document, 'components'), 'securitySchemes'),
  )
    .slice(0, 50)
    .map(([name, raw]) => schemeView(document, name, raw));
  const schemeByName = new Map(securitySchemes.map((scheme) => [scheme.name, scheme]));

  // ---- Operations ----------------------------------------------------------------------------
  const operations: OperationSummary[] = [];
  const sources = new Map<
    string,
    { pathItem: Record<string, unknown>; operation: Record<string, unknown> }
  >();
  const paths = own(document, 'paths');
  if (paths !== undefined && !isRecord(paths))
    notes.push('The "paths" section is not an object, so no endpoints are shown.');
  let skipped = 0;
  let cut = false;
  for (const [path, rawItem] of entriesOf(paths)) {
    const resolvedItem = resolve(document, rawItem, 'pathItems');
    const pathItem = resolvedItem.ok ? resolvedItem.value : undefined;
    if (!isRecord(pathItem)) {
      skipped += 1;
      continue;
    }
    for (const method of METHODS) {
      const operation = own(pathItem, method);
      if (operation === undefined) continue;
      if (!isRecord(operation)) {
        skipped += 1;
        continue;
      }
      if (operations.length >= MAX_OPERATIONS) {
        cut = true;
        continue;
      }
      const summaryText = str(own(operation, 'summary'));
      const operationId = str(own(operation, 'operationId'));
      const tags = arr(own(operation, 'tags'))
        .filter((t): t is string => typeof t === 'string' && t !== '')
        .slice(0, 20)
        .map((t) => label(t));
      const id = `${method.toUpperCase()} ${path}`;
      const text = clip(str(own(operation, 'description')) ?? '', 500).text;
      operations.push({
        id,
        method: method.toUpperCase(),
        path: label(path),
        ...(summaryText ? { summary: clip(summaryText, 300).text } : {}),
        ...(operationId ? { operationId: label(operationId) } : {}),
        tags: tags.length > 0 ? tags : [UNTAGGED],
        deprecated: own(operation, 'deprecated') === true,
        // Built from the shortened values, so one huge field cannot make the index huge.
        searchText: [
          method,
          label(path),
          clip(summaryText ?? '', 300).text,
          label(operationId ?? ''),
          tags.join(' '),
          text,
        ]
          .join(' ')
          .toLowerCase(),
      });
      sources.set(id, { pathItem, operation });
    }
  }
  if (skipped > 0)
    notes.push(
      `${skipped} ${skipped === 1 ? 'entry was' : 'entries were'} skipped because ${skipped === 1 ? 'it is' : 'they are'} not valid path items or operations.`,
    );
  if (cut) notes.push(`Only the first ${MAX_OPERATIONS} endpoints are shown.`);
  const webhooks = own(document, 'webhooks');
  if (isRecord(webhooks) && Object.keys(webhooks).length > 0)
    notes.push('Webhooks are in the document but are not shown here.');

  // ---- Tags ----------------------------------------------------------------------------------
  const tagInfo = new Map<
    string,
    { description?: string; externalDocs?: { url: string; description?: string } }
  >();
  const order: string[] = [];
  for (const raw of arr(own(document, 'tags')).slice(0, 200)) {
    const name = str(own(raw, 'name'));
    if (!name) continue;
    const key = label(name);
    if (!tagInfo.has(key)) order.push(key);
    const description = str(own(raw, 'description'));
    const docs = externalDocs(own(raw, 'externalDocs'));
    tagInfo.set(key, {
      ...(description ? { description: clip(description).text } : {}),
      ...(docs ? { externalDocs: docs } : {}),
    });
  }
  const grouped = new Map<string, string[]>();
  for (const operation of operations) {
    for (const tag of operation.tags) {
      if (!grouped.has(tag)) grouped.set(tag, []);
      grouped.get(tag)?.push(operation.id);
    }
  }
  const tagNames = [
    ...order.filter((name) => grouped.has(name)),
    ...[...grouped.keys()].filter((name) => !order.includes(name) && name !== UNTAGGED),
    ...(grouped.has(UNTAGGED) ? [UNTAGGED] : []),
  ];
  const tags: TagView[] = tagNames.map((name) => ({
    name,
    ...(tagInfo.get(name) ?? {}),
    operationIds: grouped.get(name) ?? [],
  }));

  // ---- Schemas -------------------------------------------------------------------------------
  const schemaRecord = own(own(document, 'components'), 'schemas');
  const schemaNames = entriesOf(schemaRecord)
    .slice(0, 2000)
    .map(([name]) => label(name));
  if (isRecord(schemaRecord) && Object.keys(schemaRecord).length > 2000)
    notes.push('Only the first 2000 schemas are listed.');

  const rootSecurity = own(document, 'security');
  const docs = externalDocs(own(document, 'externalDocs'));
  const openapi = str(own(document, 'openapi'));

  return {
    ...(openapi ? { openapiVersion: label(openapi) } : {}),
    info,
    servers,
    tags,
    operations,
    schemaNames,
    securitySchemes,
    ...(docs ? { externalDocs: docs } : {}),
    notes,
    getOperation(id) {
      const source = sources.get(id);
      const summary = operations.find((operation) => operation.id === id);
      if (!source || !summary) return undefined;
      return operationDetail(
        document,
        summary,
        source.pathItem,
        source.operation,
        rootSecurity,
        schemeByName,
        serverList,
      );
    },
    getSchema(name) {
      const raw = own(schemaRecord, name);
      if (raw === undefined) return undefined;
      // Seeded with its own reference: a schema that refers to itself shows a link, not a copy.
      const selfRef = `#/components/schemas/${name.replace(/~/g, '~0').replace(/\//g, '~1')}`;
      return viewSchema(document, raw, undefined, selfRef);
    },
  };
}

// ---- Security --------------------------------------------------------------------------------

function schemeView(document: unknown, name: string, raw: unknown): SecuritySchemeView {
  const resolved = resolve(document, raw, 'securitySchemes');
  const scheme = resolved.ok ? resolved.value : undefined;
  const type = str(own(scheme, 'type')) ?? 'unknown';
  const description = str(own(scheme, 'description'));
  const details: string[] = [];
  let summary = type;

  if (type === 'http') {
    const kind = str(own(scheme, 'scheme')) ?? 'unknown';
    const format = str(own(scheme, 'bearerFormat'));
    summary = `HTTP ${label(kind)}${format ? ` (${label(format)})` : ''}`;
  } else if (type === 'apiKey') {
    summary = `API key in the ${label(own(scheme, 'in'), 'unknown place')} named ${label(own(scheme, 'name'), '?')}`;
  } else if (type === 'oauth2') {
    summary = 'OAuth 2.0';
    for (const [flow, raw_] of entriesOf(own(scheme, 'flows')).slice(0, 4)) {
      details.push(`Flow: ${label(flow)}`);
      for (const key of ['authorizationUrl', 'tokenUrl', 'refreshUrl']) {
        const url = str(own(raw_, key));
        if (url) details.push(`${key}: ${label(url)}`);
      }
      for (const [scope, scopeDescription] of entriesOf(own(raw_, 'scopes')).slice(0, 50)) {
        details.push(
          `Scope ${label(scope)}${typeof scopeDescription === 'string' && scopeDescription ? `: ${clip(scopeDescription, 200).text}` : ''}`,
        );
      }
    }
  } else if (type === 'openIdConnect') {
    summary = 'OpenID Connect';
    const url = str(own(scheme, 'openIdConnectUrl'));
    if (url) details.push(`Discovery URL: ${label(url)}`);
  } else if (type === 'mutualTLS') {
    summary = 'Mutual TLS';
  }
  return {
    name: label(name),
    type: label(type),
    summary,
    ...(description ? { description: clip(description).text } : {}),
    details,
  };
}

function securityView(
  value: unknown,
  schemes: ReadonlyMap<string, SecuritySchemeView>,
): SecurityView {
  if (!Array.isArray(value)) return { declared: false, alternatives: [] };
  return {
    declared: true,
    alternatives: value.slice(0, 20).map((requirement) => ({
      schemes: entriesOf(requirement)
        .slice(0, 20)
        .map(([name, scopes]) => ({
          name: label(name),
          scopes: arr(scopes)
            .filter((s): s is string => typeof s === 'string')
            .slice(0, 50)
            .map((s) => label(s)),
          ...(schemes.has(label(name))
            ? { scheme: schemes.get(label(name)) as SecuritySchemeView }
            : {}),
        })),
    })),
  };
}

// ---- One operation ---------------------------------------------------------------------------

function operationDetail(
  document: unknown,
  summary: OperationSummary,
  pathItem: Record<string, unknown>,
  operation: Record<string, unknown>,
  rootSecurity: unknown,
  schemes: ReadonlyMap<string, SecuritySchemeView>,
  serverList: (value: unknown) => { url: string; description?: string }[],
): OperationDetail {
  const description = str(own(operation, 'description'));
  const docs = externalDocs(own(operation, 'externalDocs'));

  // Path-level parameters apply to every operation; an operation's own parameter of the same
  // name and place replaces them.
  const parameters = new Map<string, ParameterView>();
  for (const raw of [
    ...arr(own(pathItem, 'parameters')),
    ...arr(own(operation, 'parameters')),
  ].slice(0, 100)) {
    const view = parameterView(document, raw);
    if (view) parameters.set(`${view.in}:${view.name}`, view);
  }

  const body = bodyView(document, own(operation, 'requestBody'));
  const responses = entriesOf(own(operation, 'responses'))
    .slice(0, 60)
    .map(([status, raw]) => responseView(document, status, raw))
    .sort(compareStatus);

  const ownSecurity = own(operation, 'security');
  return {
    ...summary,
    ...(description ? { description: clip(description).text } : {}),
    ...(docs ? { externalDocs: docs } : {}),
    parameters: [...parameters.values()],
    ...(body ? { requestBody: body } : {}),
    responses,
    security: securityView(ownSecurity !== undefined ? ownSecurity : rootSecurity, schemes),
    servers: serverList(own(operation, 'servers')),
  };
}

function compareStatus(a: ResponseView, b: ResponseView): number {
  const rank = (status: string) =>
    /^\d{3}$/.test(status)
      ? Number(status)
      : /^[1-5]XX$/i.test(status)
        ? Number(status[0]) * 100 + 99
        : 1000;
  return rank(a.status) - rank(b.status);
}

function parameterView(document: unknown, raw: unknown): ParameterView | null {
  const resolved = resolve(document, raw, 'parameters');
  if (!resolved.ok) {
    return {
      name: label(resolved.ref, 'parameter'),
      in: '?',
      required: false,
      deprecated: false,
      examples: [],
      note: 'This parameter could not be loaded (reference not found, or outside this document).',
    };
  }
  const parameter = resolved.value;
  if (!isRecord(parameter)) return null;
  const name = label(own(parameter, 'name'), '(unnamed)');
  const description = str(own(parameter, 'description'));
  const schema = own(parameter, 'schema');
  return {
    name,
    in: label(own(parameter, 'in'), 'unknown'),
    required: own(parameter, 'required') === true || own(parameter, 'in') === 'path',
    deprecated: own(parameter, 'deprecated') === true,
    ...(description ? { description: clip(description).text } : {}),
    ...(schema !== undefined ? { schema: viewSchema(document, schema) } : {}),
    examples: examplesFor(document, parameter, schema).filter(
      (example) => example.kind === 'provided',
    ),
  };
}

function mediaTypes(document: unknown, content: unknown): MediaTypeView[] {
  return entriesOf(content)
    .slice(0, 20)
    .map(([contentType, raw]) => {
      const schema = own(raw, 'schema');
      return {
        contentType: label(contentType),
        ...(schema !== undefined ? { schema: viewSchema(document, schema) } : {}),
        examples: examplesFor(document, raw, schema),
      };
    });
}

function bodyView(document: unknown, raw: unknown): OperationDetail['requestBody'] | undefined {
  if (raw === undefined) return undefined;
  const resolved = resolve(document, raw, 'requestBodies');
  if (!resolved.ok)
    return {
      required: false,
      content: [],
      note: 'The request body could not be loaded (reference not found, or outside this document).',
    };
  const body = resolved.value;
  if (!isRecord(body)) return undefined;
  const description = str(own(body, 'description'));
  return {
    ...(description ? { description: clip(description).text } : {}),
    required: own(body, 'required') === true,
    content: mediaTypes(document, own(body, 'content')),
  };
}

function responseView(document: unknown, status: string, raw: unknown): ResponseView {
  const resolved = resolve(document, raw, 'responses');
  if (!resolved.ok) {
    return {
      status: label(status),
      headers: [],
      content: [],
      note: 'This response could not be loaded (reference not found, or outside this document).',
    };
  }
  const response = resolved.value;
  const description = str(own(response, 'description'));
  const headers: HeaderView[] = entriesOf(own(response, 'headers'))
    .slice(0, 30)
    .map(([name, rawHeader]) => {
      const header = resolve(document, rawHeader, 'headers');
      const value = header.ok ? header.value : undefined;
      const text = str(own(value, 'description'));
      const schema = own(value, 'schema');
      return {
        name: label(name),
        required: own(value, 'required') === true,
        ...(text ? { description: clip(text).text } : {}),
        ...(schema !== undefined ? { schema: viewSchema(document, schema) } : {}),
      };
    });
  return {
    status: label(status),
    ...(description ? { description: clip(description).text } : {}),
    headers,
    content: mediaTypes(document, own(response, 'content')),
  };
}

export { safeHttpUrl };
