import { describe, expect, it } from 'vitest';
import { cookiesFromHeaders, parseSetCookie } from './cookies';
import { tokenizeJsonLine } from '../../lib/json-tokens';

describe('parseSetCookie', () => {
  it('reads the name, value and attributes', () => {
    expect(parseSetCookie('id=abc123; Path=/; HttpOnly; SameSite=Lax')).toEqual({
      name: 'id',
      value: 'abc123',
      attributes: [
        { name: 'Path', value: '/' },
        { name: 'HttpOnly', value: null },
        { name: 'SameSite', value: 'Lax' },
      ],
    });
  });

  it('keeps "=" characters inside the value and a date with a comma in Expires', () => {
    const cookie = parseSetCookie('t=a=b==; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Secure');
    expect(cookie?.value).toBe('a=b==');
    expect(cookie?.attributes).toEqual([
      { name: 'Expires', value: 'Wed, 21 Oct 2026 07:28:00 GMT' },
      { name: 'Secure', value: null },
    ]);
  });

  it('allows an empty value but rejects a missing name or no "="', () => {
    expect(parseSetCookie('flag=')?.value).toBe('');
    expect(parseSetCookie('=orphan')).toBeNull();
    expect(parseSetCookie('justtext')).toBeNull();
    expect(parseSetCookie('')).toBeNull();
  });

  it('treats markup as plain text', () => {
    expect(parseSetCookie('x=<script>alert(1)</script>')?.value).toBe('<script>alert(1)</script>');
  });
});

describe('cookiesFromHeaders', () => {
  it('collects every Set-Cookie header whatever its capitalisation, and ignores the rest', () => {
    const cookies = cookiesFromHeaders([
      { name: 'Content-Type', value: 'text/plain' },
      { name: 'Set-Cookie', value: 'a=1; Path=/' },
      { name: 'set-cookie', value: 'b=2' },
      { name: 'Set-Cookie', value: 'broken' },
    ]);
    expect(cookies.map((cookie) => cookie.name)).toEqual(['a', 'b']);
  });
});

describe('tokenizeJsonLine', () => {
  const joined = (line: string) =>
    tokenizeJsonLine(line)
      .map((token) => token.text)
      .join('');

  it('always joins back into exactly the original line', () => {
    for (const line of [
      '  "name": "Product One",',
      '    "price": -99.99e2,',
      '  "ok": true, "none": null',
      'not json at all {[}] 123abc',
      '  "quote \\" inside": "a\\\\b"',
      '',
    ]) {
      expect(joined(line)).toBe(line);
    }
  });

  it('tells keys from strings, and numbers from true, false and null', () => {
    const kinds = (line: string) =>
      tokenizeJsonLine(line)
        .filter((token) => !['plain', 'brace', 'punct'].includes(token.kind))
        .map((token) => `${token.kind}:${token.text}`);
    expect(kinds('"id": 1,')).toEqual(['key:"id"', 'number:1']);
    expect(kinds('"name": "x"')).toEqual(['key:"name"', 'string:"x"']);
    expect(kinds('"a": [true, false, null]')).toEqual([
      'key:"a"',
      'boolean:true',
      'boolean:false',
      'null:null',
    ]);
  });

  it('colours brackets and braces apart from the commas and colons between them', () => {
    expect(
      tokenizeJsonLine('  "a": [1, {}],').map((token) => `${token.kind}:${token.text}`),
    ).toEqual([
      'plain:  ',
      'key:"a"',
      'punct::',
      'plain: ',
      'brace:[',
      'number:1',
      'punct:,',
      'plain: ',
      'brace:{',
      'brace:}',
      'brace:]',
      'punct:,',
    ]);
  });

  it('keeps an escaped quote inside a key or string as part of it', () => {
    const line = '  "say \\"hi\\"": "a\\b",';
    expect(tokenizeJsonLine(line).filter((token) => token.kind === 'key')).toEqual([
      { text: '"say \\"hi\\""', kind: 'key' },
    ]);
    expect(tokenizeJsonLine(line).filter((token) => token.kind === 'string')).toEqual([
      { text: '"a\\b"', kind: 'string' },
    ]);
  });

  it('does not colour numbers or words inside a string', () => {
    const tokens = tokenizeJsonLine('"order 66 is true"');
    expect(tokens).toEqual([{ text: '"order 66 is true"', kind: 'string' }]);
  });

  it('does not treat digits inside a word as a number', () => {
    expect(tokenizeJsonLine('abc123').every((token) => token.kind === 'plain')).toBe(true);
  });
});
