import {
  MAX_TEXT_LENGTH,
  type AssertionDto,
  type AssertionInput,
  type AssertionOperator,
  type AssertionType,
} from './types';

// The editor works on plain-text rows (what an input field holds). These helpers turn them into
// what the server accepts and back, and check them the way the server will.

export type ValueKind = 'text' | 'number' | 'boolean' | 'null';

export type DraftRow = {
  /** Local identity for React; not sent. */
  key: string;
  /** The server's id for a row it already has. */
  id?: string;
  type: AssertionType;
  operator: AssertionOperator;
  /** A JSON path for "jsonPath", a header name for "header", empty otherwise. */
  target: string;
  /** What the field holds: a number or text, or "true"/"false" for a boolean value. */
  expected: string;
  /** Only used by "jsonPath" with equals / notEquals. */
  valueKind: ValueKind;
  enabled: boolean;
};

export const TYPE_LABELS: Record<AssertionType, string> = {
  status: 'Status code',
  duration: 'Response time (ms)',
  bodyContains: 'Body text',
  jsonPath: 'JSON value',
  header: 'Response header',
};

export const OPERATORS: Record<AssertionType, AssertionOperator[]> = {
  status: ['equals', 'notEquals'],
  duration: ['lessThan'],
  bodyContains: ['contains', 'notContains'],
  jsonPath: ['equals', 'notEquals', 'exists', 'notExists'],
  header: ['equals', 'contains', 'exists', 'notExists'],
};

export const OPERATOR_LABELS: Record<AssertionOperator, string> = {
  equals: 'equals',
  notEquals: 'does not equal',
  lessThan: 'is less than',
  contains: 'contains',
  notContains: 'does not contain',
  exists: 'exists',
  notExists: 'does not exist',
};

/** True when the operator compares with a value (exists and notExists do not). */
export function needsValue(type: AssertionType, operator: AssertionOperator): boolean {
  if (type === 'jsonPath' || type === 'header')
    return operator !== 'exists' && operator !== 'notExists';
  return true;
}

let counter = 0;
const nextKey = () => `row-${++counter}`;

export function newRow(type: AssertionType = 'status'): DraftRow {
  return {
    key: nextKey(),
    type,
    operator: OPERATORS[type][0] as AssertionOperator,
    target: type === 'jsonPath' ? '$.' : '',
    expected: type === 'status' ? '200' : type === 'duration' ? '1000' : '',
    valueKind: 'text',
    enabled: true,
  };
}

/** A row after the user picked another type: operator, target and value start fresh. */
export function withType(row: DraftRow, type: AssertionType): DraftRow {
  return { ...newRow(type), key: row.key, ...(row.id ? { id: row.id } : {}), enabled: row.enabled };
}

export function fromDto(dto: AssertionDto): DraftRow {
  const base = { key: nextKey(), id: dto.id, enabled: dto.enabled };
  switch (dto.type) {
    case 'status':
    case 'duration':
      return {
        ...base,
        type: dto.type,
        operator: dto.operator,
        target: '',
        expected: String(dto.expected),
        valueKind: 'text',
      };
    case 'bodyContains':
      return {
        ...base,
        type: 'bodyContains',
        operator: dto.operator,
        target: '',
        expected: dto.expected,
        valueKind: 'text',
      };
    case 'jsonPath': {
      if (!('expected' in dto)) {
        return {
          ...base,
          type: 'jsonPath',
          operator: dto.operator,
          target: dto.path,
          expected: '',
          valueKind: 'text',
        };
      }
      const value = dto.expected;
      const valueKind: DraftRow['valueKind'] =
        value === null
          ? 'null'
          : typeof value === 'number'
            ? 'number'
            : typeof value === 'boolean'
              ? 'boolean'
              : 'text';
      return {
        ...base,
        type: 'jsonPath',
        operator: dto.operator,
        target: dto.path,
        expected: value === null ? '' : String(value),
        valueKind,
      };
    }
    case 'header':
      return {
        ...base,
        type: 'header',
        operator: dto.operator,
        target: dto.name,
        expected: 'expected' in dto ? dto.expected : '',
        valueKind: 'text',
      };
  }
}

/** The server's input for a row that passed `validateRows`. */
export function toInput(row: DraftRow): AssertionInput {
  const enabled = row.enabled;
  switch (row.type) {
    case 'status':
      return {
        type: 'status',
        operator: row.operator as 'equals' | 'notEquals',
        expected: Number(row.expected),
        enabled,
      };
    case 'duration':
      return { type: 'duration', operator: 'lessThan', expected: Number(row.expected), enabled };
    case 'bodyContains':
      return {
        type: 'bodyContains',
        operator: row.operator as 'contains' | 'notContains',
        expected: row.expected,
        enabled,
      };
    case 'jsonPath': {
      const path = row.target.trim();
      if (!needsValue('jsonPath', row.operator)) {
        return {
          type: 'jsonPath',
          path,
          operator: row.operator as 'exists' | 'notExists',
          enabled,
        };
      }
      const expected =
        row.valueKind === 'null'
          ? null
          : row.valueKind === 'number'
            ? Number(row.expected)
            : row.valueKind === 'boolean'
              ? row.expected === 'true'
              : row.expected;
      return {
        type: 'jsonPath',
        path,
        operator: row.operator as 'equals' | 'notEquals',
        expected,
        enabled,
      };
    }
    case 'header': {
      const name = row.target.trim();
      if (!needsValue('header', row.operator)) {
        return { type: 'header', name, operator: row.operator as 'exists' | 'notExists', enabled };
      }
      return {
        type: 'header',
        name,
        operator: row.operator as 'equals' | 'contains',
        expected: row.expected,
        enabled,
      };
    }
  }
}

const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** Problems keyed like the server's error details ("assertions.0.expected"). */
export function validateRows(rows: readonly DraftRow[]): Record<string, string> {
  const errors: Record<string, string> = {};
  rows.forEach((row, index) => {
    const at = (part: 'target' | 'expected') => `assertions.${index}.${part}`;
    if (row.type === 'status') {
      const n = Number(row.expected);
      if (row.expected.trim() === '' || !Number.isInteger(n) || n < 100 || n > 599) {
        errors[at('expected')] = 'Enter a status code from 100 to 599.';
      }
    } else if (row.type === 'duration') {
      const n = Number(row.expected);
      if (row.expected.trim() === '' || !Number.isInteger(n) || n < 1 || n > 600_000) {
        errors[at('expected')] = 'Enter a number of milliseconds from 1 to 600000.';
      }
    } else if (row.type === 'bodyContains') {
      if (row.expected === '') errors[at('expected')] = 'Enter the text to look for.';
    } else if (row.type === 'jsonPath') {
      const path = row.target.trim();
      if (path === '' || path[0] !== '$')
        errors[at('target')] = 'A path starts with $, for example $.data.id';
      else if (path.includes('..') || /[*?:]/.test(path))
        errors[at('target')] = 'Wildcards, filters and ".." are not supported.';
      if (needsValue('jsonPath', row.operator)) {
        if (
          row.valueKind === 'number' &&
          (row.expected.trim() === '' || !Number.isFinite(Number(row.expected)))
        ) {
          errors[at('expected')] = 'Enter a number.';
        }
      }
    } else if (row.type === 'header') {
      const name = row.target.trim();
      if (name === '') errors[at('target')] = 'Enter the header name.';
      else if (!HEADER_NAME.test(name)) errors[at('target')] = 'This is not a valid header name.';
      if (needsValue('header', row.operator) && row.expected === '') {
        errors[at('expected')] = 'Enter the value to compare with.';
      }
    }
    if (row.expected.length > MAX_TEXT_LENGTH) {
      errors[at('expected')] = `At most ${MAX_TEXT_LENGTH} characters.`;
    }
  });
  return errors;
}

/** A readable sentence for an assertion, for the results list. */
export function describeAssertion(dto: AssertionInput): string {
  const operator = OPERATOR_LABELS[dto.operator];
  switch (dto.type) {
    case 'status':
      return `Status code ${operator} ${dto.expected}`;
    case 'duration':
      return `Response time ${operator} ${dto.expected} ms`;
    case 'bodyContains':
      return `Body ${operator} ${JSON.stringify(dto.expected)}`;
    case 'jsonPath':
      return 'expected' in dto
        ? `${dto.path} ${operator} ${JSON.stringify(dto.expected)}`
        : `${dto.path} ${operator}`;
    case 'header':
      return 'expected' in dto
        ? `Header ${dto.name} ${operator} ${JSON.stringify(dto.expected)}`
        : `Header ${dto.name} ${operator}`;
  }
}

/** A stable text of the rows, to tell whether anything differs from what the server holds. */
export function signature(rows: readonly DraftRow[]): string {
  return JSON.stringify(rows.map((row) => ({ ...row, key: '' })));
}
