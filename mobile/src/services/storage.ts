import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEYS = {
  ACCESS_TOKEN: 'toto_crm_access_token',
  REFRESH_TOKEN: 'toto_crm_refresh_token',
  SESSION_ID: 'toto_crm_session_id',
  DEVICE_ID: 'toto_crm_device_id',
  API_BASE_URL: 'toto_crm_api_base_url',
} as const;

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // ignore on web SSR
    }
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const secureStorage = {
  async saveTokens(params: {
    accessToken: string;
    refreshToken: string;
    sessionId?: string | null;
  }): Promise<void> {
    await setItem(KEYS.ACCESS_TOKEN, params.accessToken);
    await setItem(KEYS.REFRESH_TOKEN, params.refreshToken);
    if (params.sessionId) {
      await setItem(KEYS.SESSION_ID, params.sessionId);
    }
  },

  async getAccessToken(): Promise<string | null> {
    return getItem(KEYS.ACCESS_TOKEN);
  },

  async getRefreshToken(): Promise<string | null> {
    return getItem(KEYS.REFRESH_TOKEN);
  },

  async getSessionId(): Promise<string | null> {
    return getItem(KEYS.SESSION_ID);
  },

  async getOrCreateDeviceId(): Promise<string> {
    const existing = await getItem(KEYS.DEVICE_ID);
    if (existing) return existing;
    const generated = `toto-${Platform.OS}-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    await setItem(KEYS.DEVICE_ID, generated);
    return generated;
  },

  async setApiBaseUrl(url: string): Promise<void> {
    const trimmed = url.trim().replace(/\/+$/, '');
    if (trimmed) {
      await setItem(KEYS.API_BASE_URL, trimmed);
    } else {
      await deleteItem(KEYS.API_BASE_URL);
    }
  },

  async getApiBaseUrl(): Promise<string | null> {
    return getItem(KEYS.API_BASE_URL);
  },

  async clearAuth(): Promise<void> {
    await Promise.all([
      deleteItem(KEYS.ACCESS_TOKEN),
      deleteItem(KEYS.REFRESH_TOKEN),
      deleteItem(KEYS.SESSION_ID),
    ]);
  },
};
