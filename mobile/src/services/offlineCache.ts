import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_PREFIX = 'toto_cache_v1:';

export interface CachedEntry<T> {
  data: T;
  updatedAt: string;
}

export const offlineCache = {
  async set<T>(key: string, data: T): Promise<void> {
    try {
      const entry: CachedEntry<T> = {
        data,
        updatedAt: new Date().toISOString(),
      };
      await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(entry));
    } catch {
      // Cache writes are best-effort
    }
  },

  async get<T>(key: string): Promise<CachedEntry<T> | null> {
    try {
      const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as CachedEntry<T>;
    } catch {
      return null;
    }
  },

  async clearAll(): Promise<void> {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter(k => k.startsWith(CACHE_PREFIX));
      if (cacheKeys.length > 0) {
        await AsyncStorage.multiRemove(cacheKeys);
      }
    } catch {
      // ignore
    }
  },
};
