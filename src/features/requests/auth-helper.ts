import { SECRET_MASK, type KeyValueRow, type RequestAuth, type RequestConfig } from './types';
import { VALUE_MAX } from '../../lib/limits';

// Helpers for the Auth tab. The request has one structured `auth` setting (none, Bearer, Basic or
// an API key): the server stores its credentials encrypted and returns them masked, and builds the
// real header or query parameter when it sends the request (see docs/secrets-management.md
// section 10). Nothing here ever holds a stored credential's text: only its mask and id.

// RFC 9110 "token" characters: what an HTTP header name may contain.
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

const VARIABLE_REFERENCE = /^\{\{\s*[A-Za-z_][\w.-]*\s*\}\}$/;

/** True for text that is only a `{{variable}}` reference, which is not a secret itself. */
export const isVariableReference = (text: string) => VARIABLE_REFERENCE.test(text.trim());

/** True for a credential the server holds: the browser only has its mask. */
export const isStoredCredential = (field: { value: string }) => field.value === SECRET_MASK;

/** True when an enabled header row sets Authorization (the server refuses it next to Bearer or Basic). */
export const hasAuthorizationHeader = (headers: readonly KeyValueRow[]) =>
  headers.some((row) => row.enabled && row.key.trim().toLowerCase() === 'authorization');

/**
 * True when the address would send credentials in the clear: a typed `http://` address to a
 * remote host. This machine (localhost, 127.x.x.x, ::1) is exempt, as on the server, which
 * refuses credentials from the auth setting over http:// to anywhere else.
 */
export function sendsCredentialsInClear(urlTemplate: string): boolean {
  const match = /^\s*http:\/\/(\[[^\]]*\]|[^/?#:@]+)/i.exec(urlTemplate);
  if (!match) return false;
  const host = (match[1] ?? '').toLowerCase();
  return !(host === 'localhost' || host === '[::1]' || /^127(\.\d{1,3}){3}$/.test(host));
}

/** The auth setting with nothing filled in, for a type the user just chose. */
export function blankAuth(type: RequestAuth['type']): RequestAuth | undefined {
  switch (type) {
    case 'none':
      return undefined;
    case 'bearer':
      return { type: 'bearer', token: { value: '' } };
    case 'basic':
      return { type: 'basic', username: '', password: { value: '' } };
    case 'apiKey':
      return { type: 'apiKey', in: 'header', name: '', value: { value: '' } };
  }
}

/**
 * Problems with the auth setting, keyed like the server's messages ("config.auth.username") so the
 * Auth tab shows both in the same place. Errors block saving (the server refuses them too);
 * warnings do not, because a draft may be unfinished.
 */
export const VALUE_TOO_LONG = `At most ${VALUE_MAX} characters.`;

export function validateAuth(config: RequestConfig): {
  errors: Record<string, string>;
  warnings: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const warnings: Record<string, string> = {};
  const { auth } = config;
  if (!auth || auth.type === 'none') return { errors, warnings };

  if (auth.type === 'bearer' || auth.type === 'basic') {
    if (hasAuthorizationHeader(config.headers)) {
      errors['config.auth'] =
        'The Authorization header is also set in Headers. Remove it there, or choose None here.';
    }
  }
  if (auth.type === 'bearer' && auth.token.value === '') {
    warnings['config.auth.token.value'] = 'Enter the token before sending.';
  }
  if (auth.type === 'basic') {
    if (auth.username.includes(':')) {
      errors['config.auth.username'] = 'A Basic username cannot contain a colon (:).';
    } else if (auth.username === '') {
      warnings['config.auth.username'] = 'Enter the username before sending.';
    }
    if (auth.password.value === '') {
      warnings['config.auth.password.value'] = 'Enter the password before sending.';
    }
  }
  if (auth.type === 'apiKey') {
    const name = auth.name.trim();
    if (name === '') {
      errors['config.auth.name'] = 'Enter a name.';
    } else if (auth.in === 'header' && !HEADER_NAME.test(name)) {
      errors['config.auth.name'] = 'This is not a valid header name.';
    } else if (
      auth.in === 'header'
        ? config.headers.some(
            (row) => row.enabled && row.key.trim().toLowerCase() === name.toLowerCase(),
          )
        : config.queryParams.some((row) => row.enabled && row.key === name)
    ) {
      errors['config.auth'] =
        `"${name}" is also set in ${auth.in === 'header' ? 'Headers' : 'Params'}. Remove it there, or choose None here.`;
    }
    if (auth.value.value === '')
      warnings['config.auth.value.value'] = 'Enter the key before sending.';
  }
  const credential =
    auth.type === 'bearer'
      ? (['token', auth.token] as const)
      : auth.type === 'basic'
        ? (['password', auth.password] as const)
        : (['value', auth.value] as const);
  if (credential[1].value.length > VALUE_MAX) {
    errors[`config.auth.${credential[0]}.value`] = VALUE_TOO_LONG;
  }
  return { errors, warnings };
}
