/**
 * App-wide "the database changed" signal. Coarse on purpose: any write
 * refreshes every live query. The one module-level singleton in the client.
 */
const listeners = new Set<() => void>();
let version = 0;

export function notifyDbChanged(): void {
  version++;
  for (const fn of [...listeners]) fn();
}

export function subscribeDbChanges(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function dbVersion(): number {
  return version;
}
