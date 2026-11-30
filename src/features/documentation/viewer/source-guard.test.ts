import { describe, expect, it } from 'vitest';

// A guard on the source itself. The viewer shows an untrusted document, so these things must not
// appear anywhere in its code: raw-HTML properties, ways to run strings as code, ways to send a
// request, and elements that could load or submit something. If a change needs one of them, this
// test fails and the decision has to be made on purpose (and recorded in docs/architecture.md).

const files = import.meta.glob('./**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const sources = Object.entries(files).filter(
  ([name]) => !/\.test\.tsx?$/.test(name) && !name.endsWith('fixtures.ts'),
);

// Comments may mention these words ("javascript:" is named in the rules); code may not use them.
const withoutComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const FORBIDDEN: [string, RegExp][] = [
  ['a raw-HTML property', /dangerouslySetInnerHTML/],
  ['innerHTML or outerHTML', /\b(innerHTML|outerHTML|insertAdjacentHTML)\b/],
  ['document.write', /document\.write/],
  ['eval', /\beval\s*\(/],
  ['new Function', /new\s+Function\b/],
  ['a timer given a string', /set(Timeout|Interval)\s*\(\s*['"`]/],
  ['fetch', /\bfetch\s*\(/],
  ['XMLHttpRequest', /XMLHttpRequest/],
  ['WebSocket or EventSource', /\b(WebSocket|EventSource)\b/],
  ['sendBeacon', /sendBeacon/],
  ['window.open', /window\.open/],
  ['assigning a location', /(window\.)?location(\.href)?\s*=[^=]/],
  [
    'an img, iframe, script, form, object or embed element',
    // Lower-case only: these are HTML elements. (React components such as <Link> start with a capital.)
    /<(img|iframe|script|form|object|embed|link|meta|base|video|audio|source|picture|svg)[\s>]/,
  ],
  ['a style attribute', /\bstyle\s*=\s*\{/],
  ['a javascript: url', /['"`]javascript:/i],
  ['an event handler written as a string', /\bon[a-z]+\s*=\s*['"]/],
];

describe('the viewer source', () => {
  it('has files to check', () => {
    expect(sources.length).toBeGreaterThan(10);
  });

  it.each(FORBIDDEN)('does not use %s', (_name, pattern) => {
    const offenders = sources
      .filter(([, code]) => pattern.test(withoutComments(code)))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });
});
