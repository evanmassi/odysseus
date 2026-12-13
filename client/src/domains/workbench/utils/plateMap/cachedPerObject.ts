import { isDraft } from 'immer';

export function cachedPerObject<Source extends object, Result>(
  compute: (source: Source) => Result
): (source: Source) => Result {
  const cache = new WeakMap<Source, Result>();
  return source => {
    // PITFALL: an Immer draft keeps its identity while it is edited, so caching one would serve stale results.
    if (isDraft(source)) return compute(source);
    if (!cache.has(source)) cache.set(source, compute(source));
    return cache.get(source) as Result;
  };
}

export function cachedPerObjectWith<Source extends object, With extends object, Result>(
  compute: (source: Source, extra: With) => Result
): (source: Source, extra: With) => Result {
  const cache = new WeakMap<Source, WeakMap<With, Result>>();
  return (source, extra) => {
    if (isDraft(source) || isDraft(extra)) return compute(source, extra);
    const byExtra = cache.get(source) ?? new WeakMap<With, Result>();
    cache.set(source, byExtra);
    if (!byExtra.has(extra)) byExtra.set(extra, compute(source, extra));
    return byExtra.get(extra) as Result;
  };
}
