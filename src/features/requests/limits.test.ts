import { describe, expect, it } from 'vitest';
import { VALUE_MAX } from '../../lib/limits';
import { validateRequestValues } from './validation';
import type { RequestFormValues } from './types';

const values = (config: Partial<RequestFormValues['config']>): RequestFormValues => ({
  name: 'A request',
  description: '',
  method: 'POST',
  urlTemplate: 'https://api.example.com',
  config: { queryParams: [], headers: [], body: { type: 'none' }, ...config },
});
const row = (value: string) => ({ key: 'x', value, enabled: true });
const long = 'a'.repeat(VALUE_MAX + 1);
const fits = 'a'.repeat(VALUE_MAX);

describe('values that are too long are reported, never cut', () => {
  it('in headers, params and form fields', () => {
    const { errors } = validateRequestValues(
      values({
        headers: [row(fits), row(long)],
        queryParams: [row(long)],
        body: { type: 'form', fields: [row(long)] },
      }),
    );
    expect(Object.keys(errors).sort()).toEqual([
      'config.body.fields.0.value',
      'config.headers.1.value',
      'config.queryParams.0.value',
    ]);
  });

  it('in a token, password or key', () => {
    const found = (auth: NonNullable<RequestFormValues['config']['auth']>) =>
      Object.keys(validateRequestValues(values({ auth })).errors);
    expect(found({ type: 'bearer', token: { value: long } })).toEqual(['config.auth.token.value']);
    expect(found({ type: 'basic', username: 'u', password: { value: long } })).toEqual([
      'config.auth.password.value',
    ]);
    expect(found({ type: 'apiKey', in: 'header', name: 'X-Key', value: { value: long } })).toEqual([
      'config.auth.value.value',
    ]);
    expect(found({ type: 'bearer', token: { value: fits } })).toEqual([]);
  });
});
