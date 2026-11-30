/** "1.5 KB", "12 B", "3.2 MB": sizes people can read at a glance. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "250 ms" under a second, "1.25 s" above. */
export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export type StatusCategory =
  'Informational' | 'Success' | 'Redirect' | 'Client error' | 'Server error';

export function statusCategory(statusCode: number): StatusCategory {
  if (statusCode >= 500) return 'Server error';
  if (statusCode >= 400) return 'Client error';
  if (statusCode >= 300) return 'Redirect';
  if (statusCode >= 200) return 'Success';
  return 'Informational';
}
