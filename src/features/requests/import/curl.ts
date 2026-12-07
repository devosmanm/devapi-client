import { HTTP_METHODS, type HttpMethod } from '../../collections';
import { MAX_BODY_CHARS, MAX_ROWS, MAX_TIMEOUT_MS, MIN_TIMEOUT_MS } from '../limits';
import type { KeyValueRow, RequestAuth, RequestBody, RequestFormValues } from '../types';

// Turns a pasted cURL command into the values of a new, unsaved request.
//
// It only READS text: nothing is run, no file is read, no address is contacted, and `$(...)`,
// `$VAR` and backticks stay exactly as typed. The result opens as a draft; the server checks it
// again when it is saved, and encrypts any credential in it then.

export const MAX_CURL_CHARS = 1_000_000;

export type CurlImport =
  { ok: true; values: RequestFormValues; warnings: string[] } | { ok: false; error: string };

// ---- Reading the command like a shell would (quotes, escapes, line breaks) -------------------

type Words = { ok: true; words: string[]; stoppedAt: string | null } | { ok: false; error: string };

const ANSI_ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  '\\': '\\',
  "'": "'",
  '"': '"',
  a: '\x07',
  b: '\b',
  e: '\x1b',
  f: '\f',
  v: '\v',
};

function splitWords(input: string): Words {
  const text = input.replace(/\\\r?\n/g, ' ');
  const words: string[] = [];
  let current = '';
  let started = false;
  let stoppedAt: string | null = null;
  const flush = () => {
    if (started) words.push(current);
    current = '';
    started = false;
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === "'") {
      const end = text.indexOf("'", i + 1);
      if (end < 0) return { ok: false, error: "A single quote (') is never closed." };
      current += text.slice(i + 1, end);
      started = true;
      i = end + 1;
    } else if (ch === '$' && text[i + 1] === "'") {
      // $'...' keeps backslash escapes such as \n and \x41.
      i += 2;
      started = true;
      for (;;) {
        if (i >= text.length) return { ok: false, error: "A $'...' quote is never closed." };
        const c = text[i] as string;
        if (c === "'") {
          i += 1;
          break;
        }
        if (c !== '\\') {
          current += c;
          i += 1;
          continue;
        }
        const next = text[i + 1] ?? '';
        const hex = /^x([0-9a-fA-F]{1,2})/.exec(text.slice(i + 1, i + 4));
        const unicode = /^u([0-9a-fA-F]{4})/.exec(text.slice(i + 1, i + 6));
        if (hex?.[1]) {
          current += String.fromCharCode(parseInt(hex[1], 16));
          i += 1 + hex[0].length;
        } else if (unicode?.[1]) {
          current += String.fromCharCode(parseInt(unicode[1], 16));
          i += 1 + unicode[0].length;
        } else {
          current += ANSI_ESCAPES[next] ?? next;
          i += 2;
        }
      }
    } else if (ch === '"') {
      i += 1;
      started = true;
      for (;;) {
        if (i >= text.length) return { ok: false, error: 'A double quote (") is never closed.' };
        const c = text[i] as string;
        if (c === '"') {
          i += 1;
          break;
        }
        const next = text[i + 1];
        if (c === '\\' && next !== undefined && '"\\$`\n'.includes(next)) {
          current += next;
          i += 2;
        } else {
          current += c;
          i += 1;
        }
      }
    } else if (ch === '\\') {
      if (i + 1 < text.length) {
        current += text[i + 1];
        started = true;
      }
      i += 2;
    } else if (/\s/.test(ch)) {
      flush();
      i += 1;
    } else if ('|;<>&'.includes(ch)) {
      // A pipe, a second command or a redirect: only the first command is read.
      stoppedAt = ch;
      break;
    } else {
      current += ch;
      started = true;
      i += 1;
    }
  }
  flush();
  return { ok: true, words, stoppedAt };
}

// ---- Options -----------------------------------------------------------------------------------

// Short options that take a value (curl --help all).
const SHORT_WITH_VALUE = new Set('AbcCdDeEFHKmoPQrTuUwxXyYz');
const LONG_WITH_VALUE = new Set([
  'request',
  'header',
  'data',
  'data-raw',
  'data-binary',
  'data-ascii',
  'data-urlencode',
  'user',
  'cookie',
  'user-agent',
  'referer',
  'form',
  'form-string',
  'url',
  'max-time',
  'json',
  'output',
  'proxy',
  'proxy-user',
  'cert',
  'key',
  'cacert',
  'upload-file',
  'connect-timeout',
  'retry',
  'write-out',
  'oauth2-bearer',
  'limit-rate',
  'resolve',
  'cookie-jar',
  'config',
  'dump-header',
  'range',
  'continue-at',
]);
const SHORT_TO_LONG: Record<string, string> = {
  X: 'request',
  H: 'header',
  d: 'data',
  u: 'user',
  b: 'cookie',
  A: 'user-agent',
  e: 'referer',
  F: 'form',
  m: 'max-time',
  o: 'output',
  x: 'proxy',
  E: 'cert',
  T: 'upload-file',
  c: 'cookie-jar',
  D: 'dump-header',
  w: 'write-out',
  K: 'config',
  r: 'range',
  C: 'continue-at',
};

type Option = { name: string; value: string | null };

function readOptions(words: string[]): { options: Option[]; urls: string[] } {
  const options: Option[] = [];
  const urls: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i] as string;
    if (word === '--') {
      urls.push(...words.slice(i + 1));
      break;
    }
    if (word.startsWith('--')) {
      const equals = word.indexOf('=');
      const name = equals < 0 ? word.slice(2) : word.slice(2, equals);
      if (equals >= 0) options.push({ name, value: word.slice(equals + 1) });
      else if (LONG_WITH_VALUE.has(name)) {
        options.push({ name, value: words[i + 1] ?? '' });
        i += 1;
      } else options.push({ name, value: null });
    } else if (word.startsWith('-') && word.length > 1) {
      // A cluster such as -sSL, or an option with its value attached such as -XPOST.
      for (let c = 1; c < word.length; c += 1) {
        const letter = word[c] as string;
        if (SHORT_WITH_VALUE.has(letter)) {
          const attached = word.slice(c + 1);
          const long = SHORT_TO_LONG[letter] ?? `-${letter}`;
          if (attached !== '') options.push({ name: long, value: attached });
          else {
            options.push({ name: long, value: words[i + 1] ?? '' });
            i += 1;
          }
          break;
        }
        options.push({ name: `flag-${letter}`, value: null });
      }
    } else urls.push(word);
  }
  return { options, urls };
}

// ---- Pieces ------------------------------------------------------------------------------------

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}

/** "a=1&b=2" as rows. An entry with no "=" is a name with an empty value. */
function pairs(text: string): KeyValueRow[] {
  return text
    .split('&')
    .filter((part) => part !== '')
    .map((part) => {
      const at = part.indexOf('=');
      return at < 0
        ? { key: safeDecode(part), value: '', enabled: true }
        : {
            key: safeDecode(part.slice(0, at)),
            value: safeDecode(part.slice(at + 1)),
            enabled: true,
          };
    });
}

const looksLikeJson = (text: string) => {
  const t = text.trim();
  if (!(t.startsWith('{') || t.startsWith('['))) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
};
const looksLikeForm = (text: string) =>
  text !== '' && !/[\r\n]/.test(text) && text.split('&').every((part) => part.includes('='));

function encodeData(spec: string): string | null {
  // --data-urlencode: "content", "=content", "name=content" (a file form, "@file", is not read).
  const at = spec.indexOf('=');
  if (at < 0) return spec.startsWith('@') || /^[^=]*@/.test(spec) ? null : encodeURIComponent(spec);
  const name = spec.slice(0, at);
  const content = spec.slice(at + 1);
  return name === '' ? encodeURIComponent(content) : `${name}=${encodeURIComponent(content)}`;
}

const DEFAULT_CONTENT_TYPE: Record<'json' | 'text' | 'form', string> = {
  json: 'application/json',
  text: 'text/plain; charset=utf-8',
  form: 'application/x-www-form-urlencoded',
};

// ---- The import --------------------------------------------------------------------------------

export function parseCurl(input: string): CurlImport {
  const raw = input.trim();
  if (raw === '') return { ok: false, error: 'Paste a cURL command first.' };
  if (raw.length > MAX_CURL_CHARS) {
    return { ok: false, error: 'This command is too long to import (over 1 million characters).' };
  }
  if (/\^"|\^\s*$/m.test(raw)) {
    return {
      ok: false,
      error:
        'This looks like a Windows cmd command. In your browser use "Copy as cURL (bash)" instead.',
    };
  }

  const split = splitWords(raw);
  if (!split.ok) return split;
  const [program, ...rest] = split.words;
  if (!program || !/(^|[\\/])curl(\.exe)?$/i.test(program)) {
    return { ok: false, error: 'The command must start with "curl".' };
  }

  const warnings: string[] = [];
  const warn = (message: string) => {
    if (!warnings.includes(message)) warnings.push(message);
  };
  if (split.stoppedAt) {
    warn(`Only the first command was read: it stopped at "${split.stoppedAt}".`);
  }

  const { options, urls } = readOptions(rest);

  let explicitMethod: string | null = null;
  let head = false;
  let getMode = false;
  let json = false;
  let timeoutMs: number | undefined;
  let auth: RequestAuth | undefined;
  const headers: KeyValueRow[] = [];
  const dataParts: string[] = [];
  let urlText: string | null = null;

  const setAuth = (next: RequestAuth) => {
    if (auth) warn('More than one login was given; the last one is used.');
    auth = next;
  };

  for (const { name, value } of options) {
    const v = value ?? '';
    switch (name) {
      case 'request':
        explicitMethod = v.toUpperCase();
        break;
      case 'flag-I':
      case 'head':
        head = true;
        break;
      case 'flag-G':
      case 'get':
        getMode = true;
        break;
      case 'url':
        if (urlText === null) urlText = v;
        else urls.push(v);
        break;
      case 'header': {
        const at = v.indexOf(':');
        if (at <= 0) {
          if (!v.endsWith(';')) warn(`The header "${v.slice(0, 40)}" has no ":" and was skipped.`);
          break;
        }
        const key = v.slice(0, at).trim();
        const text = v.slice(at + 1).trim();
        const lower = key.toLowerCase();
        if (lower === 'content-length') break; // worked out again when the request is sent
        if (lower === 'authorization') {
          const bearer = /^Bearer\s+(.+)$/i.exec(text);
          const basic = /^Basic\s+(.+)$/i.exec(text);
          if (bearer?.[1]) {
            setAuth({ type: 'bearer', token: { value: bearer[1] } });
            break;
          }
          if (basic?.[1]) {
            let decoded: string;
            try {
              decoded = atob(basic[1]);
            } catch {
              decoded = '';
            }
            const colon = decoded.indexOf(':');
            if (colon >= 0) {
              setAuth({
                type: 'basic',
                username: decoded.slice(0, colon),
                password: { value: decoded.slice(colon + 1) },
              });
              break;
            }
          }
        }
        headers.push({ key, value: text, enabled: true });
        break;
      }
      case 'data':
      case 'data-raw':
      case 'data-binary':
      case 'data-ascii':
        if (v.startsWith('@') && name !== 'data-raw') {
          warn('A body read from a file ("@file") cannot be imported; paste its content instead.');
        } else dataParts.push(v);
        break;
      case 'data-urlencode': {
        const encoded = encodeData(v);
        if (encoded === null) warn('A body read from a file ("@file") cannot be imported.');
        else dataParts.push(encoded);
        break;
      }
      case 'json':
        json = true;
        if (v.startsWith('@')) warn('A body read from a file ("@file") cannot be imported.');
        else dataParts.push(v);
        break;
      case 'user': {
        const colon = v.indexOf(':');
        setAuth({
          type: 'basic',
          username: colon < 0 ? v : v.slice(0, colon),
          password: { value: colon < 0 ? '' : v.slice(colon + 1) },
        });
        break;
      }
      case 'oauth2-bearer':
        setAuth({ type: 'bearer', token: { value: v } });
        break;
      case 'cookie':
        if (v.includes('=')) headers.push({ key: 'Cookie', value: v, enabled: true });
        else warn('A cookie file cannot be imported.');
        break;
      case 'user-agent':
        headers.push({ key: 'User-Agent', value: v, enabled: true });
        break;
      case 'referer':
        headers.push({ key: 'Referer', value: v, enabled: true });
        break;
      case 'max-time': {
        const seconds = Number(v);
        if (Number.isFinite(seconds) && seconds > 0) {
          const wanted = Math.round(seconds * 1000);
          timeoutMs = Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, wanted));
          if (timeoutMs !== wanted) warn(`The time limit was set to ${timeoutMs / 1000} seconds.`);
        }
        break;
      }
      case 'form':
      case 'form-string':
        warn('A multipart form (-F) is not supported yet, so its fields were skipped.');
        break;
      case 'proxy':
      case 'proxy-user':
        warn('A proxy cannot be set; the request is sent directly.');
        break;
      case 'flag-k':
      case 'insecure':
        warn('"-k / --insecure" was ignored: the server always checks certificates.');
        break;
      case 'cert':
      case 'key':
      case 'cacert':
        warn('Client certificates are not supported and were skipped.');
        break;
      case 'upload-file':
        warn('Uploading a file (-T) is not supported.');
        break;
      default:
        break; // -s -S -L -v --compressed -o and similar do not change the request
    }
  }

  // ---- Address ----
  if (urlText === null) urlText = urls.shift() ?? null;
  if (urls.length > 0) warn('Only the first address was used.');
  if (urlText === null || urlText.trim() === '') {
    return { ok: false, error: 'No address (URL) was found in the command.' };
  }
  let address = urlText.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(address) && !address.startsWith('{{')) {
    address = `http://${address}`;
    warn('The address had no http:// or https://, so http:// was added (as curl does).');
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(address) && !/^https?:\/\//i.test(address)) {
    return { ok: false, error: 'Only http:// and https:// addresses are supported.' };
  }
  const hash = address.indexOf('#');
  if (hash >= 0) address = address.slice(0, hash);
  const questionMark = address.indexOf('?');
  const base = questionMark < 0 ? address : address.slice(0, questionMark);
  let queryParams = questionMark < 0 ? [] : pairs(address.slice(questionMark + 1));

  // ---- Method and body ----
  const data = dataParts.join('&');
  let method: string = explicitMethod ?? (head ? 'HEAD' : data !== '' && !getMode ? 'POST' : 'GET');
  if (!(HTTP_METHODS as readonly string[]).includes(method)) {
    warn(`The method "${method.slice(0, 20)}" is not supported, so GET was used.`);
    method = 'GET';
  }

  const contentTypeAt = headers.findIndex((h) => h.key.toLowerCase() === 'content-type');
  const contentType = contentTypeAt >= 0 ? (headers[contentTypeAt]?.value ?? '').toLowerCase() : '';
  if (json) {
    // The app sets Content-Type: application/json itself for a JSON body; curl also adds Accept.
    if (!headers.some((h) => h.key.toLowerCase() === 'accept')) {
      headers.push({ key: 'Accept', value: 'application/json', enabled: true });
    }
  }

  let body: RequestBody = { type: 'none' };
  if (data !== '' && getMode) {
    queryParams = [...queryParams, ...pairs(data)];
  } else if (data !== '') {
    if (data.length > MAX_BODY_CHARS) {
      return { ok: false, error: 'The body is larger than the 5 MB limit.' };
    }
    const type: 'json' | 'text' | 'form' =
      json || contentType.includes('json')
        ? 'json'
        : contentType.includes('x-www-form-urlencoded') ||
            (contentType === '' && !looksLikeJson(data) && looksLikeForm(data))
          ? 'form'
          : contentType === '' && looksLikeJson(data)
            ? 'json'
            : 'text';
    body = type === 'form' ? { type, fields: pairs(data) } : { type, content: data };
    // The app sets this header itself for the body type; an identical copy would only repeat it.
    const own = contentTypeAt >= 0 ? headers[contentTypeAt] : undefined;
    if (own && own.value.trim().toLowerCase() === DEFAULT_CONTENT_TYPE[type].toLowerCase()) {
      headers.splice(contentTypeAt, 1);
    }
  }

  if (queryParams.length > MAX_ROWS) {
    queryParams = queryParams.slice(0, MAX_ROWS);
    warn(`Only the first ${MAX_ROWS} query parameters were kept.`);
  }
  if (headers.length > MAX_ROWS) {
    headers.length = MAX_ROWS;
    warn(`Only the first ${MAX_ROWS} headers were kept.`);
  }

  // ---- Name ----
  let path: string;
  try {
    path = new URL(base).pathname;
  } catch {
    path = base;
  }
  const name = `${method} ${path === '/' || path === '' ? base : path}`.slice(0, 120);

  return {
    ok: true,
    warnings,
    values: {
      name,
      method: method as HttpMethod,
      urlTemplate: base,
      description: '',
      config: {
        queryParams,
        headers,
        body,
        ...(auth ? { auth } : {}),
        ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      },
    },
  };
}
