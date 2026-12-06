import { isAxiosError } from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { Entry } from './onboarding';

export type LoginData = {
  accessToken: string;
  tokenType: 'Bearer';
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
  if (data?.success !== true || !data.data?.accessToken || data.data.tokenType !== 'Bearer') {
    throw new Error('Invalid login response');
  }
  return data.data;
}

export type ServiceEntry = Omit<Entry, 'next'> & { next: Exclude<Entry['next'], 'INTRO'> };

export async function getServiceEntry(signal: AbortSignal) {
  const { data } = await apiClient.get<ApiResponse<ServiceEntry>>('/entry', { signal });
  if (data?.success !== true || typeof data.data?.completed !== 'boolean') {
    throw new Error('Invalid entry response');
  }
  return data.data;
}
