import { Fragment, useState } from 'react';
import { searchNames, searchOperations } from '../model/search';
import type { OperationSummary, SpecView } from '../model/view-types';
import { MethodBadge } from '../../../../components/MethodBadge';

export type Selection =
  | { kind: 'overview' }
  | { kind: 'auth' }
  | { kind: 'operation'; id: string }
  | { kind: 'schema'; name: string };

type Props = {
  spec: SpecView;
  selection: Selection;
  query: string;
  onQuery: (query: string) => void;
  onSelect: (selection: Selection) => void;
};

/** A path that may break only after a "/", so it never splits in the middle of a name. */
function BreakablePath({ path }: { path: string }) {
  return (
    <>
      {path.split('/').map((part, index) => (
        <Fragment key={index}>
          {index > 0 && (
            <>
              /<wbr />
            </>
          )}
          {part}
        </Fragment>
      ))}
    </>
  );
}

// Hover and keyboard focus look alike, and the open item has a bar on its left edge.
const ITEM =
  'w-full rounded border-l-2 px-2 py-1.5 text-left text-sm transition-colors hover:bg-brand-50/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600';
const ITEM_ON = 'border-brand-600 bg-brand-50 font-medium text-brand-800';
const ITEM_OFF = 'border-transparent';

function OperationButton({
  operation,
  selected,
  onSelect,
}: {
  operation: OperationSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'page' : undefined}
      className={`flex items-baseline gap-2 ${ITEM} ${selected ? ITEM_ON : ITEM_OFF} ${
        operation.deprecated ? 'opacity-70' : ''
      }`}
    >
      <MethodBadge method={operation.method} className="w-[4.25rem] shrink-0" />
      <span className="min-w-0">
        <span className="block break-words font-mono text-[0.8125rem]">
          <BreakablePath path={operation.path} />
        </span>
        {operation.summary && (
          <span className="block truncate text-xs font-normal text-fg-muted">
            {operation.summary}
          </span>
        )}
      </span>
    </button>
  );
}

/** The left column: search, the overview, authentication, endpoints by tag, and schemas. */
export function ReferenceNav({ spec, selection, query, onQuery, onSelect }: Props) {
  const [openTags, setOpenTags] = useState<Set<string>>(() => {
    // The tag of the endpoint on show starts open, and so does a lone tag.
    const current = selection.kind === 'operation' ? selection.id : null;
    const open = spec.tags.filter(
      (tag) =>
        tag.operationIds.length > 0 &&
        (spec.tags.length === 1 || (current !== null && tag.operationIds.includes(current))),
    );
    return new Set(open.map((tag) => tag.name));
  });
  const [schemasOpen, setSchemasOpen] = useState(selection.kind === 'schema');
  const byId = new Map(spec.operations.map((operation) => [operation.id, operation]));
  const searching = query.trim() !== '';
  const operationResults = searchOperations(spec.operations, query);
  const schemaResults = searchNames(spec.schemaNames, query);

  const toggleTag = (name: string) =>
    setOpenTags((previous) => {
      const next = new Set(previous);
      if (!next.delete(name)) next.add(name);
      return next;
    });

  return (
    <nav aria-label="API reference" className="space-y-3">
      <div>
        <label htmlFor="reference-search" className="field-label">
          Search the documentation
        </label>
        <input
          id="reference-search"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Path, name, tag or text"
          autoComplete="off"
          spellCheck={false}
          className="input mt-1"
        />
      </div>

      {searching ? (
        <div className="space-y-3" aria-label="Search results">
          <p role="status" className="text-xs text-fg-secondary">
            {operationResults.total} {operationResults.total === 1 ? 'endpoint' : 'endpoints'} and{' '}
            {schemaResults.total} {schemaResults.total === 1 ? 'schema' : 'schemas'} match.
            {operationResults.total > operationResults.results.length ||
            schemaResults.total > schemaResults.results.length
              ? ' Only the first matches are listed: type more to narrow them.'
              : ''}{' '}
            <button type="button" className="link" onClick={() => onQuery('')}>
              Clear search
            </button>
          </p>
          {operationResults.results.length > 0 && (
            <ul className="space-y-0.5">
              {operationResults.results.map((operation) => (
                <li key={operation.id}>
                  <OperationButton
                    operation={operation}
                    selected={selection.kind === 'operation' && selection.id === operation.id}
                    onSelect={() => onSelect({ kind: 'operation', id: operation.id })}
                  />
                </li>
              ))}
            </ul>
          )}
          {schemaResults.results.length > 0 && (
            <div>
              <p className="text-xs font-medium text-fg-secondary">Schemas</p>
              <ul className="space-y-0.5">
                {schemaResults.results.map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => onSelect({ kind: 'schema', name })}
                      aria-current={
                        selection.kind === 'schema' && selection.name === name ? 'page' : undefined
                      }
                      className={`${ITEM} ${ITEM_OFF} font-mono text-[0.8125rem]`}
                    >
                      {name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <>
          <ul className="space-y-0.5">
            <li>
              <button
                type="button"
                onClick={() => onSelect({ kind: 'overview' })}
                aria-current={selection.kind === 'overview' ? 'page' : undefined}
                className={`${ITEM} ${selection.kind === 'overview' ? ITEM_ON : ITEM_OFF}`}
              >
                Overview
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onSelect({ kind: 'auth' })}
                aria-current={selection.kind === 'auth' ? 'page' : undefined}
                className={`${ITEM} ${selection.kind === 'auth' ? ITEM_ON : ITEM_OFF}`}
              >
                Authentication
              </button>
            </li>
          </ul>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
              Endpoints
            </h2>
            {spec.tags.length === 0 && <p className="field-hint mt-1 text-xs">No endpoints.</p>}
            <ul className="mt-1 space-y-1">
              {spec.tags.map((tag) => {
                const open = openTags.has(tag.name);
                return (
                  <li key={tag.name}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleTag(tag.name)}
                      className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm font-semibold hover:bg-brand-50/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600"
                    >
                      <span>
                        <span aria-hidden className="mr-1 inline-block w-3 text-xs">
                          {open ? '▾' : '▸'}
                        </span>
                        {tag.name}
                      </span>
                      <span className="text-xs text-fg-secondary">{tag.operationIds.length}</span>
                    </button>
                    {open && (
                      <ul className="ml-3 mt-0.5 space-y-0.5 border-l border-line pl-1">
                        {tag.operationIds.map((id) => {
                          const operation = byId.get(id);
                          if (!operation) return null;
                          return (
                            <li key={id}>
                              <OperationButton
                                operation={operation}
                                selected={selection.kind === 'operation' && selection.id === id}
                                onSelect={() => onSelect({ kind: 'operation', id })}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {spec.schemaNames.length > 0 && (
            <div>
              <button
                type="button"
                aria-expanded={schemasOpen}
                onClick={() => setSchemasOpen((value) => !value)}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted hover:bg-brand-50/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600"
              >
                <span>
                  <span aria-hidden className="mr-1 inline-block w-3">
                    {schemasOpen ? '▾' : '▸'}
                  </span>
                  Schemas
                </span>
                <span>{spec.schemaNames.length}</span>
              </button>
              {schemasOpen && (
                <ul className="mt-0.5 space-y-0.5">
                  {spec.schemaNames.map((name) => (
                    <li key={name}>
                      <button
                        type="button"
                        onClick={() => onSelect({ kind: 'schema', name })}
                        aria-current={
                          selection.kind === 'schema' && selection.name === name
                            ? 'page'
                            : undefined
                        }
                        className={`${ITEM} font-mono text-[0.8125rem] ${
                          selection.kind === 'schema' && selection.name === name
                            ? ITEM_ON
                            : ITEM_OFF
                        }`}
                      >
                        {name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </nav>
  );
}
