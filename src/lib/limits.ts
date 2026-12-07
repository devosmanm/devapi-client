// How long the text in a box may be. These repeat the server's rules (server/src/shared and each
// module's schema), which remain the ones that are enforced.
//
// Short things (names, addresses of people, searches) simply stop at the limit (`maxLength`).
// Passwords, keys and long values are never cut: a shortened password or token would fail without
// saying why, so those show a message instead.

export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
export const NAME_MAX = 120;
export const SEARCH_MAX = 100;
export const VARIABLE_NAME_MAX = 100;
/** A header name in a test or a saved value. */
export const HEADER_NAME_MAX = 100;
/** The name of a header, param or form row, a username, or the name of an API key. */
export const KEY_MAX = 200;
/** The value of a header, param or form row, a token, a password or a key. */
export const VALUE_MAX = 4096;
export const JSON_PATH_MAX = 200;
