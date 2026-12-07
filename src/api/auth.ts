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

// 로그인과 회원가입(API-33)은 같은 LoginData 응답을 쓰므로 검사를 함께 둔다.
function readLoginData(data: ApiResponse<LoginData> | undefined, message: string): LoginData {
  if (data?.success !== true || !data.data?.accessToken || data.data.tokenType !== 'Bearer') {
    throw new Error(message);
  }
  return data.data;
}

export async function login(loginId: string, password: string, signal: AbortSignal) {
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/login', { loginId, password }, { signal });
  return readLoginData(data, 'Invalid login response');
}

export type SignupInput = { loginId: string; password: string; name: string };

// 비밀번호 확인 값은 화면에서만 비교하고 서버로 보내지 않는다.
export async function signup(input: SignupInput, signal: AbortSignal): Promise<LoginData> {
  const body: SignupInput = { loginId: input.loginId, password: input.password, name: input.name.trim() };
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/signup', body, { signal });
  return readLoginData(data, 'Invalid signup response');
}

export type SignupFailure =
  | 'invalid'
  | 'loginIdUnavailable'
  | 'limitReached'
  | 'rateLimited'
  | 'disabled'
  | 'unavailable'
  | 'server'
  | 'unexpected';

export function signupFailure(error: unknown): SignupFailure {
  if (!isAxiosError<ApiResponse<unknown>>(error)) return 'unexpected';
  const response = error.response;
  // 응답 자체가 없을 때(네트워크·타임아웃)만 가입 결과를 알 수 없는 상태로 본다.
  if (!response) return 'unavailable';
  if (response.status === 400) return 'invalid';
  if (response.status === 409) return 'loginIdUnavailable';
  // Gateway가 준 429는 공통 응답 형식이 아닐 수 있어 코드가 없으면 잠시 후 재시도로 본다.
  if (response.status === 429) {
    return response.data?.error?.code === 'SIGNUP_LIMIT_REACHED' ? 'limitReached' : 'rateLimited';
  }
  // 503(가입 준비 중·일시 중지)은 일반 5xx보다 먼저 구분한다.
  if (response.status === 503) return 'disabled';
  // 예상하지 못한 5xx는 공통 오류로 안내한다(백엔드 가이드 #151).
  if (response.status >= 500) return 'server';
  return 'unexpected';
}

export type ServiceEntry = Omit<Entry, 'next'> & { next: Exclude<Entry['next'], 'INTRO'> };

export async function getServiceEntry(signal: AbortSignal) {
  const { data } = await apiClient.get<ApiResponse<ServiceEntry>>('/entry', { signal });
  if (data?.success !== true || typeof data.data?.completed !== 'boolean') {
    throw new Error('Invalid entry response');
  }
  return data.data;
}
