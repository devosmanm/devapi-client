import { describe, expect, it } from 'vitest';
import {
  blankAuth,
  hasAuthorizationHeader,
  isStoredCredential,
  isVariableReference,
  sendsCredentialsInClear,
  validateAuth,
} from './auth-helper';
import { EMPTY_CONFIG, SECRET_MASK, type RequestAuth, type RequestConfig } from './types';

const config = (
  auth: RequestAuth | undefined,
  extra: Partial<RequestConfig> = {},
): RequestConfig => ({
  ...EMPTY_CONFIG,
  ...(auth ? { auth } : {}),
  ...extra,
});
const row = (key: string, value = 'x', enabled = true) => ({ key, value, enabled });

describe('small checks', () => {
  it('recognises a variable reference', () => {
    expect(isVariableReference('{{token}}')).toBe(true);
    expect(isVariableReference('  {{ api.token-1 }}  ')).toBe(true);
    expect(isVariableReference('Bearer {{token}}')).toBe(false);
    expect(isVariableReference('abc')).toBe(false);
    expect(isVariableReference('')).toBe(false);
  });

  it('recognises the mask as a stored credential and nothing else', () => {
    expect(isStoredCredential({ value: SECRET_MASK })).toBe(true);
    expect(isStoredCredential({ value: 'abc' })).toBe(false);
    expect(isStoredCredential({ value: '' })).toBe(false);
  });

  it('sees an enabled Authorization header, in any spelling', () => {
    expect(hasAuthorizationHeader([row(' authorization ')])).toBe(true);
    expect(hasAuthorizationHeader([row('AUTHORIZATION')])).toBe(true);
    expect(hasAuthorizationHeader([row('Authorization', 'x', false)])).toBe(false);
    expect(hasAuthorizationHeader([row('X-Authorization')])).toBe(false);
    expect(hasAuthorizationHeader([])).toBe(false);
  });
});

describe('sending credentials in the clear', () => {
  it('flags http:// to a remote host', () => {
    for (const url of [
      'http://api.example.com/x',
      ' HTTP://example.org',
      'http://10.0.0.5/x',
      'http://api.example.com:8080/',
    ]) {
      expect(sendsCredentialsInClear(url), url).toBe(true);
    }
  });

  it('does not flag https, variables, or this machine', () => {
    for (const url of [
      'https://api.example.com',
      '{{baseUrl}}/x',
      '',
      'ftp://x',
      'http://localhost:3000/x',
      'http://127.0.0.1:8080/',
      'http://127.1.2.3/',
      'http://[::1]:8080/',
    ]) {
      expect(sendsCredentialsInClear(url), url).toBe(false);
    }
  });

  it('is not fooled by a host that only starts like a local one', () => {
    expect(sendsCredentialsInClear('http://localhost.evil.example/')).toBe(true);
    expect(sendsCredentialsInClear('http://127.0.0.1.evil.example/')).toBe(true);
  });
});

describe('blank settings', () => {
  it('starts each type empty, and "none" as no setting at all', () => {
    expect(blankAuth('none')).toBeUndefined();
    expect(blankAuth('bearer')).toEqual({ type: 'bearer', token: { value: '' } });
    expect(blankAuth('basic')).toEqual({ type: 'basic', username: '', password: { value: '' } });
    expect(blankAuth('apiKey')).toEqual({
      type: 'apiKey',
      in: 'header',
      name: '',
      value: { value: '' },
    });
  });
});

describe('checking the setting before saving', () => {
  it('has nothing to say about no auth or "none"', () => {
    expect(validateAuth(config(undefined, { headers: [row('Authorization')] }))).toEqual({
      errors: {},
      warnings: {},
    });
    expect(validateAuth(config({ type: 'none' }, { headers: [row('Authorization')] }))).toEqual({
      errors: {},
      warnings: {},
    });
  });

  it('refuses Bearer and Basic next to an enabled Authorization header', () => {
    for (const auth of [
      { type: 'bearer', token: { value: 'x' } },
      { type: 'basic', username: 'a', password: { value: 'b' } },
    ] as RequestAuth[]) {
      expect(
        validateAuth(config(auth, { headers: [row('Authorization')] })).errors['config.auth'],
      ).toMatch(/Authorization header is also set/);
      expect(
        validateAuth(config(auth, { headers: [row('Authorization', 'x', false)] })).errors,
      ).toEqual({});
    }
  });

  it('refuses a Basic username with a colon', () => {
    const errors = validateAuth(
      config({ type: 'basic', username: 'a:b', password: { value: 'p' } }),
    ).errors;
    expect(errors['config.auth.username']).toMatch(/colon/);
  });

  it('checks an API key name, and that it is not set twice', () => {
    const key = (name: string, where: 'header' | 'query' = 'header'): RequestAuth => ({
      type: 'apiKey',
      in: where,
      name,
      value: { value: 'v' },
    });
    expect(validateAuth(config(key(''))).errors['config.auth.name']).toBe('Enter a name.');
    expect(validateAuth(config(key('Bad Name'))).errors['config.auth.name']).toMatch(
      /valid header name/,
    );
    expect(
      validateAuth(config(key('X-Key'), { headers: [row('x-key')] })).errors['config.auth'],
    ).toMatch(/also set in Headers/);
    expect(
      validateAuth(config(key('k', 'query'), { queryParams: [row('k')] })).errors['config.auth'],
    ).toMatch(/also set in Params/);
    // A query parameter may have any name the server accepts.
    expect(validateAuth(config(key('Bad Name', 'query'))).errors).toEqual({});
    expect(validateAuth(config(key('X-Key'), { queryParams: [row('X-Key')] })).errors).toEqual({});
  });

  it('only warns about an empty credential: a draft may be unfinished', () => {
    const result = validateAuth(config({ type: 'basic', username: '', password: { value: '' } }));
    expect(result.errors).toEqual({});
    expect(Object.keys(result.warnings).sort()).toEqual([
      'config.auth.password.value',
      'config.auth.username',
    ]);
    expect(
      validateAuth(config({ type: 'bearer', token: { value: '' } })).warnings[
        'config.auth.token.value'
      ],
    ).toBeDefined();
    expect(validateAuth(config({ type: 'bearer', token: { value: '{{t}}' } })).warnings).toEqual(
      {},
    );
    // A stored credential counts as filled in.
    expect(
      validateAuth(config({ type: 'bearer', token: { value: SECRET_MASK, secretId: 's' } }))
        .warnings,
    ).toEqual({});
  });
});
