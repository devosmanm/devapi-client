import { describe, expect, it } from 'vitest';
import { EMPTY_CONFIG, type RequestConfig, type RequestFormValues } from './types';
import { jsonProblem, validateRequestValues } from './validation';

const base: RequestFormValues = {
  name: 'List users',
  method: 'GET',
  urlTemplate: 'https://api.example.com/users',
  description: '',
  config: EMPTY_CONFIG,
};
const withConfig = (config: Partial<RequestConfig>): RequestFormValues => ({
  ...base,
  config: { ...EMPTY_CONFIG, ...config },
});

describe('validateRequestValues', () => {
  it('accepts a normal request with no problems', () => {
    expect(validateRequestValues(base)).toEqual({ errors: {}, warnings: {} });
  });

  it('requires a name', () => {
    expect(validateRequestValues({ ...base, name: '  ' }).errors['name']).toBeTruthy();
  });

  it('accepts variables at the start of the URL and an empty URL', () => {
    expect(validateRequestValues({ ...base, urlTemplate: '{{baseUrl}}/users' }).warnings).toEqual(
      {},
    );
    expect(validateRequestValues({ ...base, urlTemplate: '' }).warnings).toEqual({});
  });

  it('warns about a URL without a scheme, but does not block saving', () => {
    const issues = validateRequestValues({ ...base, urlTemplate: 'api.example.com/users' });
    expect(issues.warnings['urlTemplate']).toMatch(/http/);
    expect(issues.errors).toEqual({});
  });

  it('rejects a URL longer than 8 KB', () => {
    const long = `https://a.test/${'a'.repeat(8200)}`;
    expect(validateRequestValues({ ...base, urlTemplate: long }).errors['urlTemplate']).toMatch(
      /too long/,
    );
  });

  it('rejects header names with illegal characters, by row', () => {
    const issues = validateRequestValues(
      withConfig({
        headers: [
          { key: 'Accept', value: 'x', enabled: true },
          { key: 'Bad Header', value: 'x', enabled: true },
          { key: 'Bad:Name', value: 'x', enabled: false },
        ],
      }),
    );
    expect(issues.errors['config.headers.0.key']).toBeUndefined();
    expect(issues.errors['config.headers.1.key']).toBeTruthy();
    expect(issues.errors['config.headers.2.key']).toBeTruthy();
  });

  it('warns when a row has a value but no name', () => {
    const issues = validateRequestValues(
      withConfig({ queryParams: [{ key: '', value: '1', enabled: true }] }),
    );
    expect(issues.warnings['config.queryParams.0.key']).toBeTruthy();
    expect(issues.errors).toEqual({});
  });

  it('warns, but does not block, on invalid JSON in a JSON body', () => {
    const issues = validateRequestValues(withConfig({ body: { type: 'json', content: '{"a": ' } }));
    expect(issues.warnings['config.body.content']).toMatch(/Not valid JSON/);
    expect(issues.errors).toEqual({});
  });

  it('does not check JSON validity for a text body', () => {
    expect(
      validateRequestValues(withConfig({ body: { type: 'text', content: '{"a": ' } })).warnings,
    ).toEqual({});
  });

  it('validates the timeout range and whole numbers', () => {
    const issue = (timeoutMs: number) =>
      validateRequestValues(withConfig({ timeoutMs })).errors['config.timeoutMs'];
    expect(issue(100)).toBeUndefined();
    expect(issue(60_000)).toBeUndefined();
    expect(issue(99)).toBeTruthy();
    expect(issue(60_001)).toBeTruthy();
    expect(issue(1500.5)).toBeTruthy();
  });
});

describe('jsonProblem', () => {
  it('returns null for valid or empty JSON and a message otherwise', () => {
    expect(jsonProblem('')).toBeNull();
    expect(jsonProblem('  ')).toBeNull();
    expect(jsonProblem('{"a":[1,2]}')).toBeNull();
    expect(jsonProblem('{"a":')).toEqual(expect.any(String));
  });
});
