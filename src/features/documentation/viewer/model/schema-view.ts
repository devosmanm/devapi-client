import { componentName, resolve } from './refs';
import { arr, clip, entriesOf, isRecord, jsonText, label, own, str, MAX_NAME_CHARS } from './text';
import type { SchemaView } from './view-types';

// Turns a JSON Schema (any shape, untrusted, possibly cyclic or enormous) into a bounded tree for
// display. The document's schemas are only checked shallowly at import, so nothing is assumed.

export const MAX_SCHEMA_DEPTH = 5;
export const MAX_SCHEMA_NODES = 400;
const MAX_PROPERTIES = 100;
const MAX_ENUM_VALUES = 30;

type Budget = { nodes: number };

const CONSTRAINTS: [string, string][] = [
  ['minimum', 'minimum'],
  ['maximum', 'maximum'],
  ['exclusiveMinimum', 'exclusive minimum'],
  ['exclusiveMaximum', 'exclusive maximum'],
  ['multipleOf', 'multiple of'],
  ['minLength', 'min length'],
  ['maxLength', 'max length'],
  ['pattern', 'pattern'],
  ['minItems', 'min items'],
  ['maxItems', 'max items'],
  ['minProperties', 'min properties'],
  ['maxProperties', 'max properties'],
];

const short = (value: unknown) => jsonText(value, 200, 0).text;

/** Builds the display tree for one schema. Never throws. */
export function viewSchema(
  document: unknown,
  node: unknown,
  budget: Budget = { nodes: MAX_SCHEMA_NODES },
  /** The reference this schema was reached by, so a schema that refers to itself is linked, not repeated. */
  startRef?: string,
): SchemaView {
  return build(document, node, 0, new Set(startRef ? [startRef] : []), budget);
}

function build(
  document: unknown,
  node: unknown,
  depth: number,
  stack: Set<string>,
  budget: Budget,
): SchemaView {
  budget.nodes -= 1;
  if (budget.nodes < 0) return { type: '…', constraints: [], note: 'Too large to show in full.' };

  if (node === true) return { type: 'any', constraints: [] };
  if (node === false) return { type: 'nothing is allowed', constraints: [] };
  if (!isRecord(node))
    return { type: 'unknown', constraints: [], note: 'This is not a valid schema.' };

  // References: followed inside this document only.
  const ref = str(own(node, '$ref'));
  if (ref !== undefined) {
    const named = componentName(ref, 'schemas');
    const resolved = resolve(document, node, 'schemas');
    if (!resolved.ok) {
      const why =
        resolved.reason === 'external'
          ? 'External reference, not loaded'
          : resolved.reason === 'cycle'
            ? 'Circular reference'
            : 'Reference not found';
      return {
        type: named ?? 'reference',
        ...(named ? { ref: named } : {}),
        constraints: [],
        note: `${why}: ${clip(ref, 200).text}`,
      };
    }
    const key = ref;
    if (stack.has(key) || depth >= MAX_SCHEMA_DEPTH) {
      return {
        type: named ?? 'object',
        ...(named ? { ref: named, linked: true } : {}),
        constraints: [],
      };
    }
    const next = new Set(stack).add(key);
    const inner = build(document, resolved.value, depth + 1, next, budget);
    // A sibling description next to a reference wins (OpenAPI 3.1).
    const own_ = str(own(node, 'description'));
    return {
      ...inner,
      ...(named ? { ref: named } : {}),
      ...(own_ ? { description: clip(own_).text } : {}),
    };
  }

  const view: SchemaView = { type: 'any', constraints: [] };

  // Type, with "null" shown as nullable.
  const rawType = own(node, 'type');
  const types = (Array.isArray(rawType) ? rawType : [rawType]).filter(
    (t): t is string => typeof t === 'string',
  );
  const nullable = types.includes('null') || own(node, 'nullable') === true;
  const nonNull = types.filter((t) => t !== 'null');
  if (nullable) view.nullable = true;

  const format = str(own(node, 'format'));
  if (format) view.format = label(format);
  const description = str(own(node, 'description'));
  if (description) view.description = clip(description).text;
  if (own(node, 'deprecated') === true) view.deprecated = true;
  if (own(node, 'readOnly') === true) view.readOnly = true;
  if (own(node, 'writeOnly') === true) view.writeOnly = true;

  // Allowed values.
  const enumList = own(node, 'enum');
  if (Array.isArray(enumList)) {
    view.enumValues = enumList.slice(0, MAX_ENUM_VALUES).map((value) => short(value));
    if (enumList.length > MAX_ENUM_VALUES)
      view.enumValues.push(`… ${enumList.length - MAX_ENUM_VALUES} more`);
  } else if (own(node, 'const') !== undefined) {
    view.enumValues = [short(own(node, 'const'))];
  }
  if (own(node, 'default') !== undefined) view.defaultValue = short(own(node, 'default'));
  if (own(node, 'example') !== undefined) view.example = short(own(node, 'example'));
  else {
    const examples = own(node, 'examples');
    if (Array.isArray(examples) && examples.length > 0) view.example = short(examples[0]);
  }

  for (const [key, text] of CONSTRAINTS) {
    const value = own(node, key);
    if (value !== undefined && typeof value !== 'object')
      view.constraints.push(`${text}: ${short(value)}`);
  }
  if (own(node, 'uniqueItems') === true) view.constraints.push('unique items');

  // Composition.
  for (const kind of ['allOf', 'oneOf', 'anyOf'] as const) {
    const list = arr(own(node, kind));
    if (list.length > 0 && !view.variants) {
      view.variants = {
        kind,
        schemas: list.slice(0, 20).map((item) => build(document, item, depth + 1, stack, budget)),
      };
    }
  }

  // Object properties.
  const properties = own(node, 'properties');
  if (isRecord(properties)) {
    const required = new Set(
      arr(own(node, 'required')).filter((r): r is string => typeof r === 'string'),
    );
    const entries = entriesOf(properties);
    view.properties = entries.slice(0, MAX_PROPERTIES).map(([name, child]) => ({
      name: clip(name, MAX_NAME_CHARS).text,
      required: required.has(name),
      schema: build(document, child, depth + 1, stack, budget),
    }));
    if (entries.length > MAX_PROPERTIES) view.propertiesCut = entries.length - MAX_PROPERTIES;
  }
  const additional = own(node, 'additionalProperties');
  if (additional === true) view.additionalProperties = 'any';
  else if (isRecord(additional))
    view.additionalProperties = build(document, additional, depth + 1, stack, budget);

  // Arrays.
  const items = own(node, 'items');
  if (items !== undefined) view.items = build(document, items, depth + 1, stack, budget);

  // The type line.
  if (nonNull.length > 0) {
    view.type = nonNull
      .map((t) => (t === 'array' ? `array of ${describeItems(view.items)}` : t))
      .join(' | ');
  } else if (view.properties || view.additionalProperties) view.type = 'object';
  else if (view.items) view.type = `array of ${describeItems(view.items)}`;
  else if (view.variants)
    view.type =
      view.variants.kind === 'allOf'
        ? 'all of'
        : view.variants.kind === 'oneOf'
          ? 'one of'
          : 'any of';
  else if (view.enumValues) view.type = 'value';

  return view;
}

function describeItems(items: SchemaView | undefined): string {
  if (!items) return 'any';
  return items.ref ?? items.type;
}
