import { isAxiosError } from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { Entry } from './onboarding';

export type LoginData = {
  accessToken: string;
  tokenType: 'Bearer' | 'Cookie';
  expiresIn: number;
  demoInvite?: boolean;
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

// 로그인과 회원가입이 같은 응답 계약을 사용한다.
export function readLoginData(data: ApiResponse<LoginData> | undefined, message: string): LoginData {
  const value = data?.data;
  if (data?.success !== true || !value || typeof value.user?.id !== 'string' || !value.user.id ||
    typeof value.user.name !== 'string' || !Number.isFinite(value.expiresIn) || value.expiresIn <= 0 ||
    (value.tokenType !== 'Cookie' && !(value.tokenType === 'Bearer' && typeof value.accessToken === 'string' && value.accessToken))) {
    throw new Error(message);
  }
  // Cookie 응답에서 혹시 전달된 토큰도 보관하지 않는다.
  return { ...value, accessToken: value.tokenType === 'Cookie' ? '' : value.accessToken };
}

/** HTTP DEV의 합성 데이터 시연에만 명시적으로 허용하는 기존 Bearer 계약.
 * HTTPS 및 보안 컨텍스트에서는 플래그와 무관하게 Cookie 인증을 유지한다.
 * API는 동일 출처여야 하며 운영 이미지에서는 빌드 플래그를 활성화하지 않는다. */
export function shouldUseDevBearerAuth(enabled: boolean, protocol: string, secure: boolean, sameOrigin: boolean) {
  return enabled && protocol === 'http:' && !secure && sameOrigin;
}

function isDevBearerContext() {
  const base = apiClient.defaults.baseURL || '/api/v1';
  const sameOrigin = new URL(base, window.location.href).origin === window.location.origin;
  return shouldUseDevBearerAuth(import.meta.env.VITE_ALLOW_HTTP_DEV_AUTH === 'true', window.location.protocol, window.isSecureContext === true, sameOrigin);
}

function authRequestHeaders() {
  return isDevBearerContext() ? { 'X-Payday-Browser': null } : undefined;
}

// 격리된 HTTP DEV 시연 전용. 운영 환경 및 다른 출처에서는 저장·복원하지 않는다.
const DEV_SESSION_KEY = 'payday-dev-bearer';

export function clearDevBearerSession() {
  try { sessionStorage.removeItem(DEV_SESSION_KEY); } catch { /* storage unavailable */ }
}

export function rememberDevBearerSession(session?: LoginData) {
  clearDevBearerSession();
  if (!isDevBearerContext() || session?.tokenType !== 'Bearer' || !session.accessToken) return;
  try { sessionStorage.setItem(DEV_SESSION_KEY, session.accessToken); } catch { /* memory-only fallback */ }
}

function readDevBearerToken() {
  if (!isDevBearerContext()) {
    clearDevBearerSession();
    return null;
  }
  try { return sessionStorage.getItem(DEV_SESSION_KEY); } catch { return null; }
}

export async function login(loginId: string, password: string, signal: AbortSignal) {
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/login', { loginId, password }, { signal, headers: authRequestHeaders() });
  return readLoginData(data, 'Invalid login response');
}

export async function restoreBrowserSession(signal: AbortSignal, judge = false): Promise<LoginData | null> {
  const token = judge ? null : readDevBearerToken();
  try {
    const { data } = await apiClient.get<ApiResponse<{ userId: string; demoInvite?: boolean }>>('/auth/session', {
      signal,
      headers: token ? { Authorization: `Bearer ${token}`, 'X-Payday-Browser': null } : undefined,
    });
    if (data?.success !== true || typeof data.data?.userId !== 'string' || !data.data.userId) throw new Error('Invalid session response');
    return { accessToken: token ?? '', tokenType: token ? 'Bearer' : 'Cookie', expiresIn: 0, ...(typeof data.data.demoInvite === 'boolean' ? { demoInvite: data.data.demoInvite } : {}), user: { id: data.data.userId, name: '' } };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) {
      if (!signal.aborted && token && readDevBearerToken() === token) clearDevBearerSession();
      return null;
    }
    throw error;
  }
}

export type JudgeCredentialKind = 'QR' | 'PC_CODE';

export async function exchangeJudgeInvite(kind: JudgeCredentialKind, credential: string, signal: AbortSignal) {
  const base = apiClient.defaults.baseURL || '/api/v1';
  if (!window.isSecureContext || new URL(base, window.location.href).origin !== window.location.origin) {
    throw new Error('Secure same-origin connection required');
  }
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/demo-invite/exchange',
    { kind, credential }, { signal, withCredentials: true, headers: { 'X-Payday-Browser': '1', Authorization: null } });
  const result = readLoginData(data, 'Invalid invite response');
  if (result.tokenType !== 'Cookie') throw new Error('Invalid invite session');
  return result;
}

export type JudgeInviteFailure = 'invalid' | 'conflict' | 'limited' | 'unavailable' | 'unexpected';
export function judgeInviteFailure(error: unknown): JudgeInviteFailure {
  if (!isAxiosError<ApiResponse<unknown>>(error)) return 'unexpected';
  const status = error.response?.status;
  if (status === 401 || status === 400 || status === 403) return 'invalid';
  if (status === 409 && error.response?.data?.error?.code === 'DEMO_INVITE_SESSION_CONFLICT') return 'conflict';
  if (status === 429) return 'limited';
  if (!status || status >= 500) return 'unavailable';
  return 'unexpected';
}

export async function logoutBrowserSession() {
  const { data } = await apiClient.post<ApiResponse<null>>('/auth/logout');
  if (data.success !== true) throw new Error('Logout failed');
}

export type SignupInput = { loginId: string; password: string; name: string };

// 비밀번호 확인 값은 화면에서만 비교하고 서버로 보내지 않는다.
export async function signup(input: SignupInput, signal: AbortSignal): Promise<LoginData> {
  const body: SignupInput = { loginId: input.loginId, password: input.password, name: input.name.trim() };
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/signup', body, { signal, headers: authRequestHeaders() });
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
  if (data?.success !== true || typeof data.data?.completed !== 'boolean' ||
    (data.data.next !== 'CONNECT' && data.data.next !== 'SETTINGS' && data.data.next !== 'DASHBOARD')) {
    throw new Error('Invalid entry response');
  }
  return data.data;
}

export async function enterJudge(signal: AbortSignal) {
  const base = apiClient.defaults.baseURL || '/api/v1';
  if (!window.isSecureContext || new URL(base, window.location.href).origin !== window.location.origin) throw new Error('Secure same-origin connection required');
  const config = { signal, withCredentials: true, headers: { 'X-Payday-Browser': '1', Authorization: null } };
  const session = await restoreBrowserSession(signal, true);
  if (session?.demoInvite && session.tokenType === 'Cookie') return session;
  if (session) throw new Error('Existing session conflict');
  await logoutBrowserSession();
  const prepared = await apiClient.post<ApiResponse<null>>('/auth/judge/prepare', {}, config);
  if (prepared.data.success !== true) throw new Error('Judge preparation failed');
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/judge/enter', {}, config);
  const result = readLoginData(data, 'Invalid judge response');
  if (result.tokenType !== 'Cookie') throw new Error('Invalid judge session');
  return result;
}
