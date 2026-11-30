import { describe, expect, it } from 'vitest';
import {
  describeAssertion,
  fromDto,
  needsValue,
  newRow,
  OPERATORS,
  signature,
  toInput,
  validateRows,
  withType,
  type DraftRow,
} from './rows';
import type { AssertionDto, AssertionInput } from './types';

const roundTrip = (input: AssertionInput): AssertionInput =>
  toInput(fromDto({ ...input, id: 'x' } as AssertionDto));

describe('converting between the form and the server', () => {
  it('round-trips every kind of assertion exactly', () => {
    const cases: AssertionInput[] = [
      { type: 'status', operator: 'equals', expected: 200, enabled: true },
      { type: 'status', operator: 'notEquals', expected: 404, enabled: false },
      { type: 'duration', operator: 'lessThan', expected: 1500, enabled: true },
      { type: 'bodyContains', operator: 'contains', expected: 'hello world', enabled: true },
      { type: 'bodyContains', operator: 'notContains', expected: ' spaced ', enabled: true },
      { type: 'jsonPath', path: '$.a.b[0]', operator: 'equals', expected: 'text', enabled: true },
      { type: 'jsonPath', path: '$.n', operator: 'notEquals', expected: 7, enabled: true },
      { type: 'jsonPath', path: '$.b', operator: 'equals', expected: false, enabled: true },
      { type: 'jsonPath', path: '$.b', operator: 'equals', expected: true, enabled: true },
      { type: 'jsonPath', path: '$.z', operator: 'equals', expected: null, enabled: true },
      { type: 'jsonPath', path: '$.s', operator: 'equals', expected: '', enabled: true },
      { type: 'jsonPath', path: '$.e', operator: 'exists', enabled: true },
      { type: 'jsonPath', path: '$.e', operator: 'notExists', enabled: false },
      {
        type: 'header',
        name: 'Content-Type',
        operator: 'contains',
        expected: 'json',
        enabled: true,
      },
      { type: 'header', name: 'X-A', operator: 'equals', expected: 'b', enabled: true },
      { type: 'header', name: 'X-A', operator: 'exists', enabled: true },
      { type: 'header', name: 'X-A', operator: 'notExists', enabled: true },
    ];
    for (const input of cases) expect(roundTrip(input), JSON.stringify(input)).toEqual(input);
  });

  it('keeps the server id of a row and gives new rows none', () => {
    expect(
      fromDto({ id: 'abc', type: 'status', operator: 'equals', expected: 200, enabled: true }).id,
    ).toBe('abc');
    expect(newRow().id).toBeUndefined();
  });

  it('trims a path and a header name but not an expected text', () => {
    const row: DraftRow = { ...newRow('jsonPath'), target: '  $.a  ', operator: 'exists' };
    expect(toInput(row)).toMatchObject({ path: '$.a' });
    const body: DraftRow = { ...newRow('bodyContains'), operator: 'contains', expected: '  x  ' };
    expect(toInput(body)).toMatchObject({ expected: '  x  ' });
  });

  it('starts a row of each type with a sensible operator and value', () => {
    expect(newRow('status')).toMatchObject({ operator: 'equals', expected: '200' });
    expect(newRow('duration')).toMatchObject({ operator: 'lessThan', expected: '1000' });
    expect(newRow('jsonPath')).toMatchObject({ target: '$.' });
    for (const type of Object.keys(OPERATORS) as (keyof typeof OPERATORS)[]) {
      expect(OPERATORS[type]).toContain(newRow(type).operator);
    }
  });

  it('starts fresh when the type changes but keeps the identity and the switch', () => {
    const row: DraftRow = { ...newRow('status'), id: 'srv', enabled: false, key: 'k1' };
    const changed = withType(row, 'header');
    expect(changed).toMatchObject({
      type: 'header',
      operator: 'equals',
      target: '',
      expected: '',
      id: 'srv',
      enabled: false,
      key: 'k1',
    });
  });

  it('knows which operators take a value', () => {
    expect(needsValue('status', 'equals')).toBe(true);
    expect(needsValue('bodyContains', 'contains')).toBe(true);
    expect(needsValue('jsonPath', 'exists')).toBe(false);
    expect(needsValue('jsonPath', 'equals')).toBe(true);
    expect(needsValue('header', 'notExists')).toBe(false);
    expect(needsValue('header', 'contains')).toBe(true);
  });

  it('detects changes through the signature, ignoring the local key', () => {
    const a = newRow();
    expect(signature([a])).toBe(signature([{ ...a, key: 'other' }]));
    expect(signature([a])).not.toBe(signature([{ ...a, expected: '201' }]));
  });
});

describe('checking rows before saving', () => {
  const row = (over: Partial<DraftRow>): DraftRow => ({ ...newRow('status'), ...over });

  it('accepts valid rows', () => {
    expect(
      validateRows([
        row({}),
        row({ type: 'duration', operator: 'lessThan', expected: '500' }),
        row({ type: 'bodyContains', operator: 'contains', expected: 'x' }),
        row({ type: 'jsonPath', operator: 'equals', target: '$.a', expected: 'v' }),
        row({ type: 'jsonPath', operator: 'exists', target: '$.a', expected: '' }),
        row({ type: 'header', operator: 'exists', target: 'X-A', expected: '' }),
      ]),
    ).toEqual({});
  });

  it('checks status and duration ranges and whole numbers', () => {
    for (const expected of ['', 'abc', '99', '600', '200.5', ' ']) {
      expect(validateRows([row({ expected })])['assertions.0.expected'], expected).toMatch(
        /status code/,
      );
    }
    for (const expected of ['0', '-1', '600001', '1.5', '']) {
      expect(
        validateRows([row({ type: 'duration', operator: 'lessThan', expected })])[
          'assertions.0.expected'
        ],
        expected,
      ).toMatch(/milliseconds/);
    }
  });

  it('needs text for a body search and a header comparison', () => {
    expect(
      validateRows([row({ type: 'bodyContains', operator: 'contains', expected: '' })])[
        'assertions.0.expected'
      ],
    ).toBeDefined();
    expect(
      validateRows([row({ type: 'header', operator: 'equals', target: 'X', expected: '' })])[
        'assertions.0.expected'
      ],
    ).toBeDefined();
    expect(
      validateRows([row({ type: 'header', operator: 'contains', target: 'X', expected: 'v' })]),
    ).toEqual({});
  });

  it('checks paths the way the server will', () => {
    for (const target of ['', 'a.b', '$..a', '$.*', '$.a[?(@.b)]', '$.a:b']) {
      const errors = validateRows([row({ type: 'jsonPath', operator: 'exists', target })]);
      expect(errors['assertions.0.target'], target).toBeDefined();
    }
  });

  it('checks header names', () => {
    for (const target of ['', 'Bad Name', 'a:b']) {
      expect(
        validateRows([row({ type: 'header', operator: 'exists', target })])['assertions.0.target'],
        target,
      ).toBeDefined();
    }
  });

  it('checks a number value for a JSON path', () => {
    const base = row({ type: 'jsonPath', operator: 'equals', target: '$.a', valueKind: 'number' });
    expect(validateRows([{ ...base, expected: 'x' }])['assertions.0.expected']).toBe(
      'Enter a number.',
    );
    expect(validateRows([{ ...base, expected: '' }])['assertions.0.expected']).toBe(
      'Enter a number.',
    );
    expect(validateRows([{ ...base, expected: '3.5' }])).toEqual({});
  });

  it('numbers problems by row', () => {
    const errors = validateRows([row({}), row({ expected: '700' }), row({ expected: '800' })]);
    expect(Object.keys(errors)).toEqual(['assertions.1.expected', 'assertions.2.expected']);
  });

  it('limits the length of an expected text', () => {
    const long = row({ type: 'bodyContains', operator: 'contains', expected: 'x'.repeat(1001) });
    expect(validateRows([long])['assertions.0.expected']).toMatch(/At most 1000/);
  });
});

describe('describing an assertion', () => {
  it('reads like a sentence', () => {
    expect(
      describeAssertion({ type: 'status', operator: 'equals', expected: 200, enabled: true }),
    ).toBe('Status code equals 200');
    expect(
      describeAssertion({ type: 'duration', operator: 'lessThan', expected: 500, enabled: true }),
    ).toBe('Response time is less than 500 ms');
    expect(
      describeAssertion({
        type: 'jsonPath',
        path: '$.a',
        operator: 'equals',
        expected: 'x',
        enabled: true,
      }),
    ).toBe('$.a equals "x"');
    expect(
      describeAssertion({ type: 'jsonPath', path: '$.a', operator: 'notExists', enabled: true }),
    ).toBe('$.a does not exist');
    expect(
      describeAssertion({
        type: 'header',
        name: 'X-A',
        operator: 'contains',
        expected: 'v',
        enabled: true,
      }),
    ).toBe('Header X-A contains "v"');
    expect(
      describeAssertion({
        type: 'bodyContains',
        operator: 'notContains',
        expected: 'x',
        enabled: true,
      }),
    ).toBe('Body does not contain "x"');
  });
});
