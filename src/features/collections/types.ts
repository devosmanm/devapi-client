export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export type RequestSummary = { id: string; name: string; method: HttpMethod; sortOrder: number };

export type FolderNode = {
  id: string;
  name: string;
  sortOrder: number;
  folders: FolderNode[];
  requests: RequestSummary[];
};

export type CollectionNode = {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  folders: FolderNode[];
  requests: RequestSummary[];
};

/** What the server reports after importing a Postman collection. */
export type PostmanImportResult = {
  collection: { id: string; name: string };
  folderCount: number;
  requestCount: number;
  /** Names used as {{placeholders}} in the imported requests. */
  variables: string[];
  /** What could not be carried over, in plain words. */
  warnings: string[];
};
