import { isAxiosError } from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { Entry } from './onboarding';

export type LoginData = {
  accessToken: string;
  tokenType: 'Bearer' | 'Cookie';
  expiresIn: number;
  user: { id: string; name: string };
};

type AuthFailure = 'credentials' | 'unavailable' | 'unexpected';

export function authFailure(error: unknown): AuthFailure {
  if (!isAxiosError<ApiResponse<unknown>>(error)) return 'unexpected';
  const response = error.response;
  if (response?.status === 401 && response.data?.error?.code === 'INVALID_CREDENTIALS') return 'credentials';
  if (!response || response.status >= 500) return 'unavailable';
  return 'unexpected';
}

export async function login(loginId: string, password: string, signal: AbortSignal) {
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/login', { loginId, password }, { signal });
  if (data?.success !== true || !data.data ||
    (data.data.tokenType !== 'Cookie' && !(data.data.tokenType === 'Bearer' && data.data.accessToken))) {
    throw new Error('Invalid login response');
  }
  // Cookie responses never expose the JWT. Normalize to an empty in-memory legacy token.
  return { ...data.data, accessToken: data.data.accessToken ?? '' };
}

export async function restoreBrowserSession(signal: AbortSignal): Promise<LoginData | null> {
  try {
    const { data } = await apiClient.get<ApiResponse<{ userId: string }>>('/auth/session', { signal });
    if (data.success !== true || !data.data?.userId) throw new Error('Invalid session response');
    return { accessToken: '', tokenType: 'Cookie', expiresIn: 0, user: { id: data.data.userId, name: '' } };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) return null;
    throw error;
  }
}

export async function logoutBrowserSession() {
  const { data } = await apiClient.post<ApiResponse<null>>('/auth/logout');
  if (data.success !== true) throw new Error('Logout failed');
}

export type ServiceEntry = Omit<Entry, 'next'> & { next: Exclude<Entry['next'], 'INTRO'> };

export async function getServiceEntry(signal: AbortSignal) {
  const { data } = await apiClient.get<ApiResponse<ServiceEntry>>('/entry', { signal });
  if (data?.success !== true || typeof data.data?.completed !== 'boolean') {
    throw new Error('Invalid entry response');
  }
  return data.data;
}
