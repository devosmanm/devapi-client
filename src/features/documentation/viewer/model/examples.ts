import { resolve } from './refs';
import { arr, entriesOf, isRecord, jsonText, label, own, str } from './text';
import type { ExampleView } from './view-types';

// Examples shown next to a request body, a response or a parameter: the ones the document gives,
// or, when it gives none, a simple sample made from the schema.

const SAMPLE_DEPTH = 5;
const SAMPLE_PROPERTIES = 20;

const SAMPLE_FORMATS: Record<string, string> = {
  'date-time': '2024-01-01T00:00:00Z',
  date: '2024-01-01',
  time: '12:00:00',
  email: 'user@example.com',
  uuid: '00000000-0000-4000-8000-000000000000',
  uri: 'https://example.com',
  hostname: 'example.com',
  ipv4: '192.0.2.1',
  ipv6: '2001:db8::1',
  byte: 'ZXhhbXBsZQ==',
  password: '********',
};

/** A simple value that fits the schema. Bounded in depth and size; never throws. */
export function sampleFromSchema(
  document: unknown,
  schema: unknown,
  depth = 0,
  stack: ReadonlySet<string> = new Set(),
): unknown {
  if (depth > SAMPLE_DEPTH) return null;
  if (!isRecord(schema)) return schema === true ? {} : null;

  const ref = str(own(schema, '$ref'));
  if (ref !== undefined) {
    if (stack.has(ref)) return null;
    const resolved = resolve(document, schema, 'schemas');
    return resolved.ok
      ? sampleFromSchema(document, resolved.value, depth + 1, new Set(stack).add(ref))
      : null;
  }

  // What the document already says wins.
  for (const key of ['example', 'default', 'const']) {
    const value = own(schema, key);
    if (value !== undefined) return value;
  }
  const examples = own(schema, 'examples');
  if (Array.isArray(examples) && examples.length > 0) return examples[0];
  const enumList = own(schema, 'enum');
  if (Array.isArray(enumList) && enumList.length > 0) return enumList[0];

  const variants = ['oneOf', 'anyOf']
    .map((k) => arr(own(schema, k)))
    .find((list) => list.length > 0);
  if (variants) return sampleFromSchema(document, variants[0], depth + 1, stack);
  const all = arr(own(schema, 'allOf'));
  if (all.length > 0) {
    const merged: Record<string, unknown> = {};
    for (const part of all.slice(0, 10)) {
      const value = sampleFromSchema(document, part, depth + 1, stack);
      if (isRecord(value)) Object.assign(merged, value);
      else return value;
    }
    return merged;
  }

  const rawType = own(schema, 'type');
  const type = (Array.isArray(rawType) ? rawType : [rawType]).find(
    (t) => typeof t === 'string' && t !== 'null',
  ) as string | undefined;
  const hasProperties = isRecord(own(schema, 'properties'));

  if (type === 'object' || (type === undefined && hasProperties)) {
    const result: Record<string, unknown> = {};
    const required = new Set(
      arr(own(schema, 'required')).filter((r): r is string => typeof r === 'string'),
    );
    const props = entriesOf(own(schema, 'properties'));
    // Required properties first, then the rest, up to a limit.
    const ordered = [
      ...props.filter(([name]) => required.has(name)),
      ...props.filter(([name]) => !required.has(name)),
    ];
    for (const [name, child] of ordered.slice(0, SAMPLE_PROPERTIES)) {
      result[name] = sampleFromSchema(document, child, depth + 1, stack);
    }
    return result;
  }
  if (type === 'array') return [sampleFromSchema(document, own(schema, 'items'), depth + 1, stack)];
  if (type === 'string') {
    const format = str(own(schema, 'format'));
    return (format !== undefined ? SAMPLE_FORMATS[format] : undefined) ?? 'string';
  }
  if (type === 'integer' || type === 'number') return 0;
  if (type === 'boolean') return true;
  return type === undefined ? {} : null;
}

function exampleFromValue(
  name: string,
  value: unknown,
  kind: ExampleView['kind'],
  note?: string,
): ExampleView {
  // A string value is shown as the text it is; anything else as JSON.
  const shown =
    typeof value === 'string'
      ? { text: value.slice(0, 20_000), clipped: value.length > 20_000 }
      : jsonText(value);
  return { label: name, text: shown.text, clipped: shown.clipped, kind, ...(note ? { note } : {}) };
}

/**
 * The examples of one place (a media type or a parameter): its "example", its "examples" map, or a
 * sample made from the schema when the document gives none.
 */
export function examplesFor(document: unknown, holder: unknown, schema: unknown): ExampleView[] {
  const found: ExampleView[] = [];
  if (!isRecord(holder)) return found;

  const single = own(holder, 'example');
  if (single !== undefined) found.push(exampleFromValue('Example', single, 'provided'));

  for (const [name, raw] of entriesOf(own(holder, 'examples')).slice(0, 10)) {
    const resolved = resolve(document, raw, 'examples');
    if (!resolved.ok) {
      found.push({
        label: label(name),
        text: '',
        clipped: false,
        kind: 'provided',
        note: 'This example could not be loaded (reference not found, or outside this document).',
      });
      continue;
    }
    const example = resolved.value;
    if (!isRecord(example)) continue;
    const title = str(own(example, 'summary')) ?? name;
    if (own(example, 'value') !== undefined) {
      found.push(exampleFromValue(label(title), own(example, 'value'), 'provided'));
    } else if (str(own(example, 'externalValue')) !== undefined) {
      found.push({
        label: label(title),
        text: '',
        clipped: false,
        kind: 'provided',
        note: 'This example is stored outside the document, so it is not shown.',
      });
    }
  }

  if (found.length === 0 && schema !== undefined) {
    const sample = sampleFromSchema(document, schema);
    found.push(exampleFromValue('Generated from the schema', sample, 'generated'));
  }
  return found;
}
