import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { secureStorage } from '../services/storage';
import {
  AttendanceCorrection,
  AttendanceSession,
  EmployeeDashboardPayload,
  ExpenseItem,
  HRNotification,
  HRPolicies,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  MobileRole,
  MobileUser,
  MonthlyAttendanceSummary,
  OfficialDocumentItem,
  OrderItem,
  PayoutItem,
  TodayAttendancePayload,
} from '../types';

const DEFAULT_PROD_API = 'https://toto-dev-crm-2.onrender.com';

export function getDefaultApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  const extraUrl = Constants.expoConfig?.extra?.apiUrl as string | undefined;
  if (extraUrl && extraUrl.trim()) {
    return extraUrl.trim().replace(/\/+$/, '');
  }
  if (__DEV__) {
    if (Platform.OS === 'android') return 'http://10.0.2.2:5000';
    return 'http://localhost:5000';
  }
  return DEFAULT_PROD_API;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let onUnauthorizedCallback: (() => void) | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function registerUnauthorizedHandler(cb: () => void): void {
  onUnauthorizedCallback = cb;
}

export async function resolveApiBaseUrl(): Promise<string> {
  const custom = await secureStorage.getApiBaseUrl();
  return custom || getDefaultApiBaseUrl();
}

async function rotateRefreshToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const refreshToken = await secureStorage.getRefreshToken();
      if (!refreshToken) return null;

      const baseUrl = await resolveApiBaseUrl();
      const deviceId = await secureStorage.getOrCreateDeviceId();

      const res = await fetch(`${baseUrl}/api/mobile/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken, deviceId }),
      });

      if (!res.ok) {
        await secureStorage.clearAuth();
        onUnauthorizedCallback?.();
        return null;
      }

      const data = await res.json();
      if (!data?.accessToken || !data?.refreshToken) {
        await secureStorage.clearAuth();
        onUnauthorizedCallback?.();
        return null;
      }

      await secureStorage.saveTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        sessionId: data.sessionId,
      });
      return data.accessToken as string;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  opts: { auth?: boolean; retryOn401?: boolean } = {}
): Promise<T> {
  const useAuth = opts.auth !== false;
  const retryOn401 = opts.retryOn401 !== false;
  const baseUrl = await resolveApiBaseUrl();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (useAuth) {
    const token = await secureStorage.getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && useAuth && retryOn401) {
    const newAccessToken = await rotateRefreshToken();
    if (newAccessToken) {
      return request<T>(path, options, { auth: true, retryOn401: false });
    }
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || `HTTP ${res.status}` };
  }

  if (!res.ok) {
    throw new ApiError(
      json?.error || json?.message || `Request failed (${res.status})`,
      res.status,
      json?.code
    );
  }

  return json as T;
}

export interface MobileLoginResponse {
  success: boolean;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  deviceId: string;
  user: MobileUser;
  role: MobileRole | null;
  policies: HRPolicies;
}

export const mobileApi = {
  // Auth & Device
  async login(params: {
    email: string;
    password: string;
    deviceName?: string;
  }): Promise<MobileLoginResponse> {
    const deviceId = await secureStorage.getOrCreateDeviceId();
    return request<MobileLoginResponse>(
      '/api/mobile/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({
          email: params.email.trim(),
          password: params.password,
          deviceId,
          platform: Platform.OS,
          deviceName: params.deviceName || `${Platform.OS.toUpperCase()} Device`,
          appVersion: Constants.expoConfig?.version || '1.0.0',
        }),
      },
      { auth: false, retryOn401: false }
    );
  },

  async refreshSession(): Promise<{
    accessToken: string;
    refreshToken: string;
    user: MobileUser;
    role: MobileRole | null;
    policies: HRPolicies;
  }> {
    const refreshToken = await secureStorage.getRefreshToken();
    if (!refreshToken) {
      throw new ApiError('No refresh token', 401);
    }
    const deviceId = await secureStorage.getOrCreateDeviceId();
    return request(
      '/api/mobile/auth/refresh',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken, deviceId }),
      },
      { auth: false, retryOn401: false }
    );
  },

  async logout(): Promise<void> {
    const refreshToken = await secureStorage.getRefreshToken();
    const deviceId = await secureStorage.getOrCreateDeviceId();
    try {
      await request(
        '/api/mobile/auth/logout',
        {
          method: 'POST',
          body: JSON.stringify({ refreshToken, deviceId }),
        },
        { auth: true, retryOn401: false }
      );
    } catch {
      // Clear local session regardless
    } finally {
      await secureStorage.clearAuth();
    }
  },

  async registerPushToken(pushToken: string): Promise<void> {
    const deviceId = await secureStorage.getOrCreateDeviceId();
    await request('/api/mobile/devices/push-token', {
      method: 'POST',
      body: JSON.stringify({ deviceId, pushToken, platform: Platform.OS }),
    });
  },

  // Employee Dashboard & Attendance
  getEmployeeDashboard(): Promise<EmployeeDashboardPayload> {
    return request('/api/hr/employee/dashboard');
  },

  getTodayAttendance(): Promise<TodayAttendancePayload> {
    return request('/api/attendance/today');
  },

  checkIn(payload: {
    workMode?: 'office' | 'remote' | 'field';
    latitude?: number | null;
    longitude?: number | null;
    accuracy?: number | null;
    notes?: string;
  }): Promise<{ success: boolean; session: AttendanceSession; message?: string }> {
    return request('/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  checkOut(payload: {
    latitude?: number | null;
    longitude?: number | null;
    accuracy?: number | null;
    notes?: string;
  }): Promise<{ success: boolean; session: AttendanceSession }> {
    return request('/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  startBreak(payload: {
    breakTypeId?: string;
    notes?: string;
  }): Promise<{ success: boolean; breakSession: any; session: AttendanceSession }> {
    return request('/api/attendance/break/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  endBreak(): Promise<{ success: boolean; breakSession: any; session: AttendanceSession }> {
    return request('/api/attendance/break/end', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  getAttendanceHistory(params?: {
    month?: string;
    limit?: number;
  }): Promise<{ sessions: AttendanceSession[] }> {
    const qs = new URLSearchParams();
    if (params?.month) qs.set('month', params.month);
    if (params?.limit) qs.set('limit', String(params.limit));
    return request(`/api/attendance/history${qs.toString() ? `?${qs}` : ''}`);
  },

  getAttendanceSummary(month?: string): Promise<MonthlyAttendanceSummary> {
    const qs = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/api/attendance/summary${qs}`);
  },

  getCorrections(): Promise<{ corrections: AttendanceCorrection[] }> {
    return request('/api/attendance/corrections');
  },

  submitCorrection(payload: {
    attendanceDate: string;
    requestedCheckIn?: string;
    requestedCheckOut?: string;
    reason: string;
  }): Promise<{ success: boolean; correction: AttendanceCorrection }> {
    return request('/api/attendance/corrections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Leaves
  getLeaveTypes(): Promise<{ leaveTypes: LeaveType[] }> {
    return request('/api/leaves/types');
  },

  getLeaveBalances(): Promise<{ balances: LeaveBalance[] }> {
    return request('/api/leaves/balance');
  },

  getLeaves(scope?: 'mine' | 'team' | 'all'): Promise<{ leaves: LeaveRequest[] }> {
    const qs = scope ? `?scope=${scope}` : '';
    return request(`/api/leaves${qs}`);
  },

  applyLeave(payload: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    reason: string;
  }): Promise<{ success: boolean; leave: LeaveRequest }> {
    return request('/api/leaves/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  cancelLeave(id: string): Promise<{ success: boolean }> {
    return request(`/api/leaves/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  approveLeave(id: string, notes?: string): Promise<{ success: boolean }> {
    return request(`/api/leaves/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  rejectLeave(id: string, notes?: string): Promise<{ success: boolean }> {
    return request(`/api/leaves/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  // Notifications
  getNotifications(): Promise<{
    notifications: HRNotification[];
    unreadCount: number;
  }> {
    return request('/api/hr/notifications');
  },

  markNotificationsRead(ids?: string[]): Promise<{ success: boolean }> {
    return request('/api/hr/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  getNotificationPreferences(): Promise<{
    preferences: Record<string, boolean>;
  }> {
    return request('/api/hr/notifications/preferences');
  },

  updateNotificationPreferences(
    preferences: Record<string, boolean>
  ): Promise<{ success: boolean }> {
    return request('/api/hr/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences }),
    });
  },

  // CRM Modules (reusing existing Express REST endpoints)
  getOrders(): Promise<OrderItem[]> {
    return request('/api/orders');
  },

  createOrder(payload: {
    clientName: string;
    projectTitle: string;
    amount: number;
    paidAmount?: number;
    status?: string;
    dueDate?: string;
  }): Promise<OrderItem> {
    return request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getExpenses(): Promise<ExpenseItem[]> {
    return request('/api/expenses');
  },

  createExpense(payload: {
    title: string;
    category: string;
    amount: number;
    date?: string;
  }): Promise<ExpenseItem> {
    return request('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getPayouts(): Promise<PayoutItem[]> {
    return request('/api/payouts');
  },

  getDocuments(): Promise<{ documents: OfficialDocumentItem[] } | OfficialDocumentItem[]> {
    return request('/api/documents');
  },

  verifyDocument(code: string): Promise<any> {
    return request(`/api/verify/${encodeURIComponent(code.trim())}`, {}, { auth: false });
  },
};
