// Mirrors the server's limits (server/src/shared/limits.ts) so the form can warn early.
// The server is authoritative and enforces them even if this file drifts.
export const MAX_URL_LENGTH = 8 * 1024;
export const MAX_BODY_CHARS = 5 * 1024 * 1024;
export const MAX_ROWS = 100;
export const MIN_TIMEOUT_MS = 100;
export const MAX_TIMEOUT_MS = 60_000;
export const DEFAULT_TIMEOUT_MS = 30_000;
