import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import NetInfo from '@react-native-community/netinfo';
import {
  mobileApi,
  registerUnauthorizedHandler,
  resolveApiBaseUrl,
} from '../api/client';
import { secureStorage } from '../services/storage';
import { getExpoPushTokenSafe } from '../services/notifications';
import { offlineCache } from '../services/offlineCache';
import { HRPolicies, MobileRole, MobileUser, PermissionAction } from '../types';

interface AuthContextValue {
  user: MobileUser | null;
  role: MobileRole | null;
  policies: HRPolicies;
  isLoading: boolean;
  isAuthenticated: boolean;
  isOnline: boolean;
  apiBaseUrl: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setServerUrl: (url: string) => Promise<void>;
  hasPermission: (module: string, action?: PermissionAction) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [role, setRole] = useState<MobileRole | null>(null);
  const [policies, setPolicies] = useState<HRPolicies>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState('');

  const handleForceLogout = useCallback(() => {
    setUser(null);
    setRole(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(handleForceLogout);
  }, [handleForceLogout]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected !== false);
    });
    return () => unsub();
  }, []);

  const syncPushToken = useCallback(async () => {
    const token = await getExpoPushTokenSafe();
    if (token) {
      await mobileApi.registerPushToken(token).catch(() => {});
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const url = await resolveApiBaseUrl();
        if (mounted) setApiBaseUrl(url);

        const refreshToken = await secureStorage.getRefreshToken();
        if (!refreshToken) {
          if (mounted) setIsLoading(false);
          return;
        }

        const res = await mobileApi.refreshSession();
        await secureStorage.saveTokens({
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
        });
        if (mounted) {
          setUser(res.user);
          setRole(res.role);
          setPolicies(res.policies || {});
        }
        syncPushToken();
      } catch {
        await secureStorage.clearAuth();
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [syncPushToken]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await mobileApi.login({ email, password });
      await secureStorage.saveTokens({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        sessionId: res.sessionId,
      });
      setUser(res.user);
      setRole(res.role);
      setPolicies(res.policies || {});
      syncPushToken();
    },
    [syncPushToken]
  );

  const logout = useCallback(async () => {
    await mobileApi.logout();
    await offlineCache.clearAll();
    setUser(null);
    setRole(null);
  }, []);

  const setServerUrl = useCallback(async (url: string) => {
    await secureStorage.setApiBaseUrl(url);
    const resolved = await resolveApiBaseUrl();
    setApiBaseUrl(resolved);
  }, []);

  const hasPermission = useCallback(
    (module: string, action: PermissionAction = 'view') => {
      if (!user) return false;
      const roleName = (user.role || '').toLowerCase();
      if (roleName === 'super admin' || roleName === 'admin' || roleName === 'founder') {
        return true;
      }
      const perms = role?.permissions?.[module];
      if (!perms) return false;
      return Boolean(perms[action]);
    },
    [user, role]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        policies,
        isLoading,
        isAuthenticated: Boolean(user),
        isOnline,
        apiBaseUrl,
        login,
        logout,
        setServerUrl,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
