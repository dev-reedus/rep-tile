/** Memoizes `load` per key; a rejected load is forgotten so the next call retries. */
export function cachedLoader<K, V>(
  load: (key: K) => Promise<V>,
): (key: K) => Promise<V> {
  const cache = new Map<K, Promise<V>>();
  return (key) => {
    let p = cache.get(key);
    if (p === undefined) {
      p = load(key).catch((e: unknown) => {
        cache.delete(key);
        throw e;
      });
      cache.set(key, p);
    }
    return p;
  };
}
