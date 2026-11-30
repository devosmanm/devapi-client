export type TokenKind =
  'key' | 'string' | 'number' | 'boolean' | 'null' | 'brace' | 'punct' | 'plain';

export type Token = { text: string; kind: TokenKind };

// A JSON string (optionally followed by ":" which makes it a key), a number, true/false, null,
// a bracket or brace, or a comma / colon.
const PATTERN =
  /("(?:\\.|[^"\\\n])*")(\s*:)?|(?<![\w.])(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|\b(true|false)\b|\b(null)\b|([{}[\]])|([,:])/g;

/**
 * Splits one line of JSON into pieces to colour. The pieces always join back into exactly the
 * original line, so colouring can never change or hide any of the text. Text that is not valid
 * JSON is simply left as "plain" where it does not match.
 */
export function tokenizeJsonLine(line: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const match of line.matchAll(PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) tokens.push({ text: line.slice(last, start), kind: 'plain' });
    if (match[1] !== undefined) {
      tokens.push({ text: match[1], kind: match[2] !== undefined ? 'key' : 'string' });
      if (match[2] !== undefined) tokens.push({ text: match[2], kind: 'punct' });
    } else if (match[3] !== undefined) {
      tokens.push({ text: match[3], kind: 'number' });
    } else if (match[4] !== undefined) {
      tokens.push({ text: match[4], kind: 'boolean' });
    } else if (match[5] !== undefined) {
      tokens.push({ text: match[5], kind: 'null' });
    } else if (match[6] !== undefined) {
      tokens.push({ text: match[6], kind: 'brace' });
    } else {
      tokens.push({ text: match[7] ?? '', kind: 'punct' });
    }
    last = start + match[0].length;
  }
  if (last < line.length) tokens.push({ text: line.slice(last), kind: 'plain' });
  return tokens;
}

// One colour per kind of piece, shared by the response viewer and the documentation viewer. The
// colours are theme tokens (styles/index.css), so each has a light and a dark value that keep
// readable contrast: keys indigo, strings green, numbers blue, true/false purple, null pink,
// brackets stronger than the commas and colons between them.
export const TOKEN_CLASS: Record<TokenKind, string> = {
  key: 'text-code-key',
  string: 'text-code-string',
  number: 'text-code-number',
  boolean: 'font-medium text-code-boolean',
  null: 'font-medium text-code-null',
  brace: 'text-code-brace',
  punct: 'text-code-punct',
  plain: 'text-fg-secondary',
};
