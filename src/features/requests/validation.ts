import { MAX_BODY_CHARS, MAX_TIMEOUT_MS, MAX_URL_LENGTH, MIN_TIMEOUT_MS } from './limits';
import type { RequestFormValues } from './types';
import { JSON_PATH_MAX, VALUE_MAX } from '../../lib/limits';
import { validateAuth, VALUE_TOO_LONG } from './auth-helper';

/**
 * Problems found before saving. Keys match the paths the server uses in its error details
 * (for example "config.headers.0.key"), so client and server messages show in the same place.
 *
 * - errors block saving (the server would refuse them too).
 * - warnings do not block saving: unfinished drafts are allowed, but sending will need a fix.
 */
export type Issues = { errors: Record<string, string>; warnings: Record<string, string> };

// Same rule as the server and the environments: what a variable may be called.
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_.-]{0,99}$/;

// RFC 9110 "token" characters: what an HTTP header name may contain.
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** Returns a readable parse problem, or null when the text is valid JSON. */
export function jsonProblem(text: string): string | null {
  if (text.trim() === '') return null;
  try {
    JSON.parse(text);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid JSON.';
  }
}

export function validateRequestValues(values: RequestFormValues): Issues {
  const errors: Record<string, string> = {};
  const warnings: Record<string, string> = {};
  const { config } = values;

  if (values.name.trim() === '') errors['name'] = 'Name is required.';

  const url = values.urlTemplate.trim();
  if (url.length > MAX_URL_LENGTH) {
    errors['urlTemplate'] = `The URL is too long (maximum ${MAX_URL_LENGTH} characters).`;
  } else if (url !== '' && !/^(\{\{|https?:\/\/)/i.test(url)) {
    warnings['urlTemplate'] = 'Start the URL with http://, https:// or a {{variable}}.';
  }

  config.headers.forEach((row, index) => {
    const path = `config.headers.${index}`;
    if (row.key.trim() === '') {
      if (row.value.trim() !== '') warnings[`${path}.key`] = 'This row has a value but no name.';
    } else if (!HEADER_NAME.test(row.key.trim())) {
      errors[`${path}.key`] =
        "Header names can only contain letters, digits and - _ . ~ ! # $ % & ' * + ^ ` |";
    }
  });

  config.queryParams.forEach((row, index) => {
    if (row.key.trim() === '' && row.value.trim() !== '') {
      warnings[`config.queryParams.${index}.key`] = 'This row has a value but no name.';
    }
  });

  // A value that is too long is reported, never cut: it may be a token.
  const valueLists = [
    ['config.headers', config.headers],
    ['config.queryParams', config.queryParams],
    ['config.body.fields', config.body.type === 'form' ? config.body.fields : []],
  ] as const;
  for (const [base, rows] of valueLists) {
    rows.forEach((row, index) => {
      if (row.value.length > VALUE_MAX) errors[`${base}.${index}.value`] = VALUE_TOO_LONG;
    });
  }

  const { body } = config;
  if (body.type === 'json') {
    const problem = jsonProblem(body.content);
    if (problem) warnings['config.body.content'] = `Not valid JSON yet: ${problem}`;
  }
  if ((body.type === 'json' || body.type === 'text') && body.content.length > MAX_BODY_CHARS) {
    errors['config.body.content'] = 'The body is larger than the 5 MB limit.';
  }
  if (body.type === 'form') {
    body.fields.forEach((row, index) => {
      if (row.key.trim() === '' && row.value.trim() !== '') {
        warnings[`config.body.fields.${index}.key`] = 'This row has a value but no name.';
      }
    });
  }

  const authIssues = validateAuth(config);
  Object.assign(errors, authIssues.errors);
  Object.assign(warnings, authIssues.warnings);

  if (config.timeoutMs !== undefined) {
    const t = config.timeoutMs;
    if (!Number.isInteger(t) || t < MIN_TIMEOUT_MS || t > MAX_TIMEOUT_MS) {
      errors['config.timeoutMs'] =
        `Use a whole number of milliseconds from ${MIN_TIMEOUT_MS} to ${MAX_TIMEOUT_MS}.`;
    }
  }

  const seenVariables = new Set<string>();
  (config.extract ?? []).forEach((row, index) => {
    const path = `config.extract.${index}`;
    const variable = row.variable.trim();
    if (variable === '') errors[`${path}.variable`] = 'Enter a variable name.';
    else if (!VARIABLE_NAME.test(variable)) {
      errors[`${path}.variable`] =
        'Use letters, digits, _ . and -, starting with a letter or _ (at most 100 characters).';
    } else if (seenVariables.has(variable)) {
      errors[`${path}.variable`] = 'Two rows save to the same variable.';
    }
    seenVariables.add(variable);
    if (row.from === 'jsonPath') {
      const text = row.path.trim();
      if (!text.startsWith('$') || text === '$.' || text.length > JSON_PATH_MAX) {
        errors[`${path}.path`] = 'Enter a path starting with $, for example $.data.token';
      } else if (/[*?()@]|\.\.|\[\s*:/.test(text)) {
        errors[`${path}.path`] =
          'Wildcards, filters and ".." are not supported. Name one value, such as $.items[0].id';
      }
    } else if (!HEADER_NAME.test(row.name.trim())) {
      errors[`${path}.name`] = 'Enter a header name, for example X-Session-Id.';
    }
  });

  return { errors, warnings };
}
