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
