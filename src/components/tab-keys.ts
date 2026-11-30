/**
 * The tab to move to for a key press in a tab list: ArrowRight / ArrowLeft (wrapping), Home and
 * End. Returns undefined for any other key, so normal typing and Tab are left alone.
 */
export function nextTab<T extends string>(
  key: string,
  ids: readonly T[],
  current: T,
): T | undefined {
  const at = ids.indexOf(current);
  if (key === 'ArrowRight') return ids[(at + 1) % ids.length];
  if (key === 'ArrowLeft') return ids[(at - 1 + ids.length) % ids.length];
  if (key === 'Home') return ids[0];
  if (key === 'End') return ids[ids.length - 1];
  return undefined;
}
