export type Issue = { code: string; message: string; path: string };

/** What the server found when checking a document. Nothing is saved by checking. */
export type AnalysisReport = {
  valid: boolean;
  format: 'json' | 'yaml' | null;
  openapiVersion: string | null;
  title: string | null;
  apiVersion: string | null;
  errors: Issue[];
  warnings: Issue[];
  /** Kept in the stored document exactly as written, but not interpreted by this app. */
  unsupported: Issue[];
  accepted: {
    paths: number;
    operations: number;
    schemas: number;
    securitySchemes: number;
    tags: number;
    servers: number;
  };
  truncated: boolean;
};

export type RevisionSummary = {
  id: string;
  version: number;
  openapiVersion: string;
  title: string;
  sourceFormat: 'json' | 'yaml';
  sizeBytes: number;
  createdAt: string;
};

export type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  revisionCount: number;
  latest: RevisionSummary | null;
  createdAt: string;
  updatedAt: string;
};

export type Project = {
  id: string;
  name: string;
  description: string | null;
  revisions: RevisionSummary[];
  createdAt: string;
  updatedAt: string;
};

export type Endpoint = {
  method: string;
  path: string;
  summary: string | null;
  operationId: string | null;
  tags: string[];
  deprecated: boolean;
};

export type RevisionDetail = RevisionSummary & {
  endpoints: Endpoint[];
  endpointsTruncated: boolean;
};

/** Same as the server's limit: a larger file is refused before it is even read. */
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;
