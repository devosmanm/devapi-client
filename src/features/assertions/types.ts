import type { ExecutionResult } from '../execution/types';

export type Scalar = string | number | boolean | null;

/** What the server stores and returns. Data only: there is nowhere to put code. */
export type AssertionInput = (
  | { type: 'status'; operator: 'equals' | 'notEquals'; expected: number }
  | { type: 'duration'; operator: 'lessThan'; expected: number }
  | { type: 'bodyContains'; operator: 'contains' | 'notContains'; expected: string }
  | { type: 'jsonPath'; path: string; operator: 'equals' | 'notEquals'; expected: Scalar }
  | { type: 'jsonPath'; path: string; operator: 'exists' | 'notExists' }
  | { type: 'header'; name: string; operator: 'equals' | 'contains'; expected: string }
  | { type: 'header'; name: string; operator: 'exists' | 'notExists' }
) & { enabled: boolean };

export type AssertionDto = AssertionInput & { id: string };

export type AssertionType = AssertionInput['type'];
export type AssertionOperator =
  'equals' | 'notEquals' | 'lessThan' | 'contains' | 'notContains' | 'exists' | 'notExists';

export type ResultStatus = 'passed' | 'failed' | 'skipped' | 'error';

export type AssertionResult = { assertionId: string; status: ResultStatus; message: string };

export type TestSummary = {
  total: number;
  passed: number;
  failed: number;
  errors: number;
  skipped: number;
};

export type TestRun = {
  execution: ExecutionResult;
  results: AssertionResult[];
  summary: TestSummary;
};

export const MAX_ASSERTIONS = 50;
export const MAX_TEXT_LENGTH = 1000;
