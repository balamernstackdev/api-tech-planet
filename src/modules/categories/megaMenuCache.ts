const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

let megaMenuCache: CacheEntry<any> | null = null;

export function getMegaMenuCache<T>(): T | null {
  if (!megaMenuCache) return null;
  if (Date.now() > megaMenuCache.expiresAt) {
    megaMenuCache = null;
    return null;
  }
  return megaMenuCache.data as T;
}

export function setMegaMenuCache<T>(data: T): void {
  megaMenuCache = {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
}

export function invalidateMegaMenuCache(): void {
  megaMenuCache = null;
}
