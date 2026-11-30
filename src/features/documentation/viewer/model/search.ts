import type { OperationSummary } from './view-types';

// Search over what the model has already shortened and lower-cased. Every word typed must appear
// somewhere in an endpoint's method, path, summary, operation id, tags or description.

export const MAX_RESULTS = 200;
const MAX_WORDS = 8;

export function words(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '')
    .slice(0, MAX_WORDS);
}

export function searchOperations(
  operations: readonly OperationSummary[],
  query: string,
): { results: OperationSummary[]; total: number } {
  const needles = words(query);
  if (needles.length === 0) return { results: [], total: 0 };
  const matches = operations.filter((operation) =>
    needles.every((needle) => operation.searchText.includes(needle)),
  );
  return { results: matches.slice(0, MAX_RESULTS), total: matches.length };
}

export function searchNames(
  names: readonly string[],
  query: string,
): { results: string[]; total: number } {
  const needles = words(query);
  if (needles.length === 0) return { results: [], total: 0 };
  const matches = names.filter((name) =>
    needles.every((needle) => name.toLowerCase().includes(needle)),
  );
  return { results: matches.slice(0, MAX_RESULTS), total: matches.length };
}
