import { AuthLoginResponse, AuthUser } from '../types';
import { apiClient, authSession, unwrapResource } from './client';
import { normalizeUser } from './normalizers';

export interface LoginCredentials {
  email: string;
  password: string;
}

export async function loginRequest(credentials: LoginCredentials): Promise<AuthLoginResponse> {
  const response = await apiClient.post('/auth/login', credentials);
  const unwrapped = unwrapResource<Record<string, any>>(response.data);

  const token: string =
    unwrapped?.token ??
    unwrapped?.access_token ??
    response.data?.token ??
    response.data?.access_token ??
    '';

  if (!token) {
    throw new Error('لم يتم استلام رمز المصادقة (Sanctum Token) من الخادم.');
  }

  const rawUser = unwrapped?.user ?? response.data?.user ?? unwrapped;
  const user = normalizeUser(rawUser);

  authSession.setSession(token, user);
  return { token, user };
}

export async function fetchMeRequest(): Promise<AuthUser> {
  const response = await apiClient.get('/auth/me');
  const unwrapped = unwrapResource<Record<string, any>>(response.data);
  const user = normalizeUser(unwrapped?.user ?? unwrapped);
  authSession.setUser(user);
  return user;
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    authSession.clear();
  }
}
