import { createContext, Fragment, useContext, useEffect, useState } from 'react';
import type { SchemaView } from '../model/view-types';
import { SafeText } from './SafeText';

type Props = {
  schema: SchemaView;
  /** Opens a named schema from the schemas list. */
  onOpenSchema: (name: string) => void;
};

// Shared table styling. On narrow screens a table is shown as stacked blocks (name, type, then
// description) because three columns do not fit; the column titles then stay for screen readers only.
export const TABLE = 'block w-full text-left sm:table';
export const THEAD = 'sr-only sm:not-sr-only sm:table-header-group';
export const TBODY = 'block sm:table-row-group';
export const TR = 'block border-t border-line py-3 sm:table-row sm:py-0';
export const TH = 'pb-2 pr-4 text-xs font-semibold uppercase tracking-wide text-fg-muted';
export const TD = 'block py-0.5 pr-4 align-top sm:table-cell sm:py-3';
const LABEL = 'text-xs font-semibold uppercase tracking-wide text-fg-muted';

// "Expand all" and "Collapse all" reach every row below through this. A row follows it only after
// the user has pressed one of them (epoch above 0); until then each row keeps its own state.
type Expansion = { epoch: number; open: boolean };
const ExpansionContext = createContext<Expansion>({ epoch: 0, open: true });

/** Whether a schema has more to show than its own type: parts, items, variants or other properties. */
export function isExpandable(schema: SchemaView): boolean {
  if (schema.properties && schema.properties.length > 0) return true;
  if (schema.variants || schema.additionalProperties) return true;
  const items = schema.items;
  if (!items) return false;
  // A plain "array of string" says everything in its type; anything more is worth opening.
  return (
    isExpandable(items) ||
    Boolean(items.ref) ||
    Boolean(items.description) ||
    Boolean(items.enumValues) ||
    items.constraints.length > 0 ||
    items.defaultValue !== undefined ||
    items.example !== undefined ||
    Boolean(items.note) ||
    Boolean(items.format) ||
    Boolean(items.nullable) ||
    Boolean(items.readOnly) ||
    Boolean(items.writeOnly) ||
    Boolean(items.deprecated)
  );
}

function hasToggles(schema: SchemaView): boolean {
  return (
    (schema.properties?.some((property) => isExpandable(property.schema)) ?? false) ||
    (schema.items ? hasToggles(schema.items) : false) ||
    (schema.variants?.schemas.some(hasToggles) ?? false) ||
    (schema.additionalProperties && schema.additionalProperties !== 'any'
      ? hasToggles(schema.additionalProperties)
      : false)
  );
}

/** One schema: its type and facts, then its parts as a table of properties. */
export function SchemaTree({ schema, onOpenSchema }: Props) {
  const [expansion, setExpansion] = useState<Expansion>({ epoch: 0, open: true });
  return (
    <ExpansionContext.Provider value={expansion}>
      <div className="space-y-3 text-[0.9375rem] leading-relaxed">
        {hasToggles(schema) && (
          <p className="flex gap-3 text-sm">
            <button
              type="button"
              className="link"
              onClick={() =>
                setExpansion((previous) => ({ epoch: previous.epoch + 1, open: true }))
              }
            >
              Expand all
            </button>
            <button
              type="button"
              className="link"
              onClick={() =>
                setExpansion((previous) => ({ epoch: previous.epoch + 1, open: false }))
              }
            >
              Collapse all
            </button>
          </p>
        )}
        <SchemaNode schema={schema} onOpenSchema={onOpenSchema} depth={0} />
      </div>
    </ExpansionContext.Provider>
  );
}

/** A schema's type, flags and facts, then its parts. */
function SchemaNode({ schema, onOpenSchema, depth }: Props & { depth: number }) {
  return (
    <div className="space-y-2">
      <TypeLine schema={schema} onOpenSchema={onOpenSchema} />
      <SchemaDetails schema={schema} onOpenSchema={onOpenSchema} depth={depth} />
    </div>
  );
}

/** Everything about a schema except its type line: description, facts, then its parts. */
export function SchemaDetails({ schema, onOpenSchema, depth = 0 }: Props & { depth?: number }) {
  return (
    <div className="space-y-2">
      <SafeText text={schema.description} className="text-fg-secondary" />
      <SchemaFacts schema={schema} />
      <SchemaParts schema={schema} onOpenSchema={onOpenSchema} depth={depth} />
    </div>
  );
}

/** The type of a schema, with a link when it is a named schema, and a line of flags in words. */
export function TypeLine({ schema, onOpenSchema }: Props) {
  const flags = [
    schema.nullable && 'nullable',
    schema.readOnly && 'read only',
    schema.writeOnly && 'write only',
  ].filter((flag): flag is string => Boolean(flag));
  return (
    <span className="block space-y-0.5">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {schema.ref && (
          <button
            type="button"
            onClick={() => onOpenSchema(schema.ref as string)}
            className="link font-mono text-[0.8125rem] font-medium"
            aria-label={`Open the ${schema.ref} schema`}
          >
            {schema.ref}
          </button>
        )}
        {(!schema.ref || schema.type !== schema.ref) &&
          // "all of" and the like are shown by the label above the parts, so not twice.
          !(schema.variants && /^(all|one|any) of$/.test(schema.type)) && (
            <code className="font-mono text-[0.8125rem] font-medium text-brand-800">
              {schema.type}
              {schema.format ? ` (${schema.format})` : ''}
            </code>
          )}
      </span>
      {(flags.length > 0 || schema.deprecated) && (
        <span className="flex flex-wrap gap-x-2 text-xs text-fg-muted">
          {flags.map((flag) => (
            <span key={flag}>{flag}</span>
          ))}
          {schema.deprecated && <span className="text-warning">deprecated</span>}
        </span>
      )}
    </span>
  );
}

/** Notes, allowed values, limits, default and example of a schema. */
export function SchemaFacts({ schema }: { schema: SchemaView }) {
  return (
    <>
      {schema.note && <p className="notice notice-warning text-sm">{schema.note}</p>}
      {schema.enumValues && (
        <p className="text-sm">
          <span className="text-fg-secondary">Allowed values: </span>
          {schema.enumValues.map((value, index) => (
            <code
              key={index}
              className="mr-1 rounded bg-surface-muted px-1.5 py-0.5 text-[0.8125rem]"
            >
              {value}
            </code>
          ))}
        </p>
      )}
      {schema.constraints.length > 0 && (
        <p className="text-sm text-fg-secondary">{schema.constraints.join(' · ')}</p>
      )}
      {schema.defaultValue !== undefined && (
        <p className="text-sm">
          <span className="text-fg-secondary">Default: </span>
          <code className="rounded bg-surface-muted px-1.5 py-0.5 text-[0.8125rem]">
            {schema.defaultValue}
          </code>
        </p>
      )}
      {schema.example !== undefined && (
        <p className="text-sm">
          <span className="text-fg-secondary">Example: </span>
          <code className="rounded bg-surface-muted px-1.5 py-0.5 text-[0.8125rem]">
            {schema.example}
          </code>
        </p>
      )}
    </>
  );
}

function SchemaParts({ schema, onOpenSchema, depth }: Props & { depth: number }) {
  return (
    <>
      {schema.variants && (
        <div className="space-y-1">
          <p className={LABEL}>
            {schema.variants.kind === 'allOf'
              ? 'All of'
              : schema.variants.kind === 'oneOf'
                ? 'One of'
                : 'Any of'}
          </p>
          <ul className="space-y-3 border-l-2 border-line pl-4">
            {schema.variants.schemas.map((variant, index) => (
              <li key={index}>
                <SchemaNode schema={variant} onOpenSchema={onOpenSchema} depth={depth} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {schema.properties && schema.properties.length > 0 && (
        <div className="space-y-1">
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <caption className="sr-only">Properties</caption>
              <thead className={THEAD}>
                <tr className="sm:table-row">
                  <th scope="col" className={`${TH} w-[30%]`}>
                    Property
                  </th>
                  <th scope="col" className={`${TH} w-[22%]`}>
                    Type
                  </th>
                  <th scope="col" className={TH}>
                    Description
                  </th>
                </tr>
              </thead>
              <tbody className={TBODY}>
                {schema.properties.map((property) => (
                  <PropertyRow
                    key={property.name}
                    property={property}
                    onOpenSchema={onOpenSchema}
                    depth={depth}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {schema.propertiesCut ? (
            <p className="field-hint mt-1 text-sm">
              {schema.propertiesCut} more properties are not shown.
            </p>
          ) : null}
        </div>
      )}
      {schema.additionalProperties && (
        <div className="space-y-1">
          <p className={LABEL}>Other properties</p>
          <div className="border-l-2 border-line pl-4">
            {schema.additionalProperties === 'any' ? (
              <p className="text-sm">Any value.</p>
            ) : (
              <SchemaNode
                schema={schema.additionalProperties}
                onOpenSchema={onOpenSchema}
                depth={depth + 1}
              />
            )}
          </div>
        </div>
      )}
      {schema.items && (
        <div className="space-y-1">
          <p className={LABEL}>Items</p>
          <div className="border-l-2 border-line pl-4">
            <SchemaNode schema={schema.items} onOpenSchema={onOpenSchema} depth={depth + 1} />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * One property: its name with required or optional, its type, and its description and facts.
 * A property with parts of its own has a button that opens them in the row below. The first level
 * starts open; deeper levels start closed. Closed parts stay in the page (hidden), so nothing is lost.
 */
function PropertyRow({
  property,
  onOpenSchema,
  depth,
}: {
  property: NonNullable<SchemaView['properties']>[number];
  onOpenSchema: (name: string) => void;
  depth: number;
}) {
  const { schema } = property;
  const expandable = isExpandable(schema);
  const expansion = useContext(ExpansionContext);
  const [open, setOpen] = useState(depth < 1);
  useEffect(() => {
    if (expansion.epoch > 0) setOpen(expansion.open);
  }, [expansion.epoch, expansion.open]);

  return (
    <Fragment>
      <tr className={TR}>
        <td className={TD}>
          <span className="flex flex-wrap items-baseline gap-x-2">
            {expandable && (
              <button
                type="button"
                aria-expanded={open}
                aria-label={`${open ? 'Collapse' : 'Expand'} ${property.name}`}
                onClick={() => setOpen((value) => !value)}
                className="-ml-1 w-5 shrink-0 rounded text-xs text-fg-muted hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                <span aria-hidden>{open ? '▾' : '▸'}</span>
              </button>
            )}
            <code className="break-all font-mono text-sm font-semibold">{property.name}</code>
          </span>
          <span
            className={`block text-xs ${expandable ? 'pl-5' : ''} ${
              property.required ? 'font-medium text-danger' : 'text-fg-muted'
            }`}
          >
            {property.required ? 'required' : 'optional'}
          </span>
        </td>
        <td className={TD}>
          <TypeLine schema={schema} onOpenSchema={onOpenSchema} />
        </td>
        <td className={`${TD} space-y-1.5`}>
          <SafeText text={schema.description} className="text-fg-secondary" />
          <SchemaFacts schema={schema} />
        </td>
      </tr>
      {expandable && (
        <tr hidden={!open} className="block sm:table-row">
          <td colSpan={3} className="block pb-4 pl-4 sm:table-cell sm:pl-6">
            <div className="border-l-2 border-line pl-4">
              <SchemaParts schema={schema} onOpenSchema={onOpenSchema} depth={depth + 1} />
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
