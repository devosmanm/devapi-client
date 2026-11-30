import type { HttpMethod } from '../collections/types';

export { SECRET_MASK } from '../../lib/secret-mask';

/** A credential of the auth setting: the mask plus its `secretId` when the server holds it. */
export type AuthField = { value: string; secretId?: string };

/** The structured authentication setting (absent means none). See docs/secrets-management.md section 10. */
export type RequestAuth =
  | { type: 'none' }
  | { type: 'bearer'; token: AuthField }
  | { type: 'basic'; username: string; password: AuthField }
  | { type: 'apiKey'; in: 'header' | 'query'; name: string; value: AuthField };

/** `secretId` identifies a stored credential and must be sent back unchanged to keep it. */
export type KeyValueRow = { key: string; value: string; enabled: boolean; secretId?: string };

export type RequestBody =
  | { type: 'none' }
  | { type: 'json'; content: string }
  | { type: 'text'; content: string }
  | { type: 'form'; fields: KeyValueRow[] };

export type RequestConfig = {
  queryParams: KeyValueRow[];
  headers: KeyValueRow[];
  body: RequestBody;
  auth?: RequestAuth;
  timeoutMs?: number;
};

export type SavedRequest = {
  id: string;
  collectionId: string;
  folderId: string | null;
  name: string;
  method: HttpMethod;
  urlTemplate: string;
  description: string | null;
  config: RequestConfig;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

/** Everything the request builder can edit. */
export type RequestFormValues = {
  name: string;
  method: HttpMethod;
  urlTemplate: string;
  description: string;
  config: RequestConfig;
};

export const EMPTY_CONFIG: RequestConfig = { queryParams: [], headers: [], body: { type: 'none' } };
