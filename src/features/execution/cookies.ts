export type ParsedCookie = {
  name: string;
  value: string;
  /** Attributes in the order sent. A flag such as Secure or HttpOnly has no value. */
  attributes: { name: string; value: string | null }[];
};

/**
 * Reads one `Set-Cookie` header value ("id=abc; Path=/; HttpOnly"). Returns null when there is no
 * cookie name, which browsers also refuse. Nothing here is trusted: the result is only ever shown
 * as plain text.
 */
export function parseSetCookie(header: string): ParsedCookie | null {
  const [pair = '', ...rest] = header.split(';');
  const equals = pair.indexOf('=');
  if (equals <= 0) return null;
  const name = pair.slice(0, equals).trim();
  if (name === '') return null;

  const attributes = rest
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => {
      const at = part.indexOf('=');
      return at === -1
        ? { name: part, value: null }
        : { name: part.slice(0, at).trim(), value: part.slice(at + 1).trim() };
    });

  return { name, value: pair.slice(equals + 1).trim(), attributes };
}

/** The cookies a response set, from its headers (each Set-Cookie header arrives separately). */
export function cookiesFromHeaders(headers: { name: string; value: string }[]): ParsedCookie[] {
  return headers
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((header) => parseSetCookie(header.value))
    .filter((cookie): cookie is ParsedCookie => cookie !== null);
}
