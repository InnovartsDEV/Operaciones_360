export function omitKeys<T extends object>(row: T, keys: readonly string[]): T {
  if (keys.length === 0) return row;
  const copy = { ...row } as Record<string, unknown>;
  for (const key of keys) delete copy[key];
  return copy as T;
}
