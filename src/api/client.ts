import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { AuthUser } from '../types';

/**
 * Resolve VITE_API_URL cleanly so any of:
 * - http://localhost:8000
 * - http://localhost:8000/api
 * - http://localhost:8000/api/v1
 * normalizes consistently to `/api/v1`.
 */
const rawBaseUrl =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() ||
  'https://cafe.danadp.com/api/v1';

function normalizeApiBaseUrl(url: string): string {
  const trimmed = url.replace(/\/+$/, '');
  if (/\/api\/v\d+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/\/api$/i.test(trimmed)) {
    return `${trimmed}/v1`;
  }
  return `${trimmed}/api/v1`;
}

export const API_BASE_URL = normalizeApiBaseUrl(rawBaseUrl);

// Resolve backend origin for relative storage image URLs (e.g. `/storage/menu/...`)
export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+$/i, '');

export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || path.startsWith('data:') || path.startsWith('blob:')) {
    return path;
  }
  return `${BACKEND_ORIGIN}/${path.replace(/^\/+/, '')}`;
}

// Secure Sanctum token & authenticated user session manager (sessionStorage + memory)
const TOKEN_KEY = 'qaf_sanctum_token';
const USER_KEY = 'qaf_sanctum_user';

let memoryToken: string | null = null;

export const authSession = {
  getToken(): string | null {
    if (memoryToken) return memoryToken;
    try {
      return window.sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  setSession(token: string, user: AuthUser): void {
    memoryToken = token;
    try {
      window.sessionStorage.setItem(TOKEN_KEY, token);
      window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage quota errors; memoryToken remains active
    }
  },

  getUser(): AuthUser | null {
    try {
      const raw = window.sessionStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  },

  setUser(user: AuthUser): void {
    try {
      window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore
    }
  },

  clear(): void {
    memoryToken = null;
    try {
      window.sessionStorage.removeItem(TOKEN_KEY);
      window.sessionStorage.removeItem(USER_KEY);
    } catch {
      // Ignore
    }
  },
};

export const AUTH_UNAUTHORIZED_EVENT = 'qaf:auth-unauthorized';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 20000,
});

// Attach Sanctum Bearer token on every outgoing request
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = authSession.getToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Intercept 401 responses: clear invalid/expired Sanctum token and notify AuthContext
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      const hadToken = Boolean(authSession.getToken());
      authSession.clear();
      if (hadToken) {
        window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
      }
    }
    return Promise.reject(error);
  }
);

/** Unwrap standard Laravel API Resource `{ data: T }` or direct `T` payloads */
export function unwrapResource<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in (payload as Record<string, unknown>) &&
    (payload as Record<string, unknown>).data !== undefined
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

/** Extract clean Arabic user-facing message from Laravel 422/401/403/404/500 responses */
export function extractApiError(err: unknown, fallback = 'تعذّر الاتصال بالخادم، يرجى المحاولة مرة أخرى.'): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return `تعذّر الوصول إلى خادم الـ API (${API_BASE_URL}). تأكد من تشغيل خادم Laravel وضبط VITE_API_URL.`;
    }
    const data = err.response.data as
      | { message?: string; error?: string; errors?: Record<string, string[]> }
      | undefined;

    if (data?.errors && typeof data.errors === 'object') {
      const firstFieldErrors = Object.values(data.errors).find(
        (list) => Array.isArray(list) && list.length > 0
      );
      if (firstFieldErrors?.[0]) {
        return firstFieldErrors[0];
      }
    }
    if (data?.message) return data.message;
    if (data?.error) return data.error;

    if (err.response.status === 401) return 'انتهت الجلسة أو بيانات الدخول غير صحيحة.';
    if (err.response.status === 403) return 'ليس لديك صلاحية للوصول إلى هذا الإجراء.';
    if (err.response.status === 404) return 'العنصر المطلوب غير موجود.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
