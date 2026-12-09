import { isAxiosError } from 'axios';
import { apiClient, type ApiResponse } from './client';
import type { Entry } from './onboarding';

export type LoginData = {
  accessToken: string;
  tokenType: 'Bearer' | 'Cookie';
  expiresIn: number;
  user: { id: string; name: string };
  demoInvite?: boolean;
  student?: boolean;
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

export async function restoreBrowserSession(signal: AbortSignal): Promise<LoginData | null> {
  const token = readDevBearerToken();
  try {
    const { data } = await apiClient.get<ApiResponse<{ userId: string; demoInvite?: boolean; student?: boolean }>>('/auth/session', {
      signal,
      headers: token ? { Authorization: `Bearer ${token}`, 'X-Payday-Browser': null } : undefined,
    });
    if (data?.success !== true || typeof data.data?.userId !== 'string' || !data.data.userId) throw new Error('Invalid session response');
    return { accessToken: token ?? '', tokenType: token ? 'Bearer' : 'Cookie', expiresIn: 0, user: { id: data.data.userId, name: '' }, ...(data.data.demoInvite === true ? { demoInvite: true } : {}), ...(data.data.student === true && data.data.demoInvite !== true ? { student: true } : {}) };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) {
      if (!signal.aborted && token && readDevBearerToken() === token) clearDevBearerSession();
      return null;
    }
    throw error;
  }
}

export async function logoutBrowserSession() {
  const { data } = await apiClient.post<ApiResponse<null>>('/auth/logout');
  if (data.success !== true) throw new Error('Logout failed');
}

export type SignupInput = { loginId: string; password: string; name: string };

// 비밀번호 확인 값은 화면에서만 비교하고 서버로 보내지 않는다.
export async function signup(input: SignupInput, signal: AbortSignal, student = false): Promise<LoginData> {
  const body: SignupInput = { loginId: input.loginId, password: input.password, name: input.name.trim() };
  const headers = student ? { 'X-Payday-Student': '1', 'X-Payday-Browser': '1' } : authRequestHeaders();
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/signup', body, { signal, headers });
  const session = readLoginData(data, 'Invalid signup response');
  if (student && session.tokenType !== 'Cookie') throw new Error('Invalid student session');
  return session;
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

/** Common QR: restore only a confirmed demo session, never silently replace a normal login. */
export async function enterJudge(signal: AbortSignal): Promise<LoginData> {
  const base = apiClient.defaults.baseURL || '/api/v1';
  if (!window.isSecureContext || window.location.protocol !== 'https:' ||
      new URL(base, window.location.href).origin !== window.location.origin) throw new Error('Secure same-origin connection required');
  const existing = await restoreBrowserSession(signal);
  if (existing?.demoInvite && existing.tokenType === 'Cookie') return existing;
  if (existing) throw new Error('Existing session conflict');
  // An expired session cookie can still block prepare. Clear it only after a confirmed 401.
  await logoutBrowserSession();
  signal.throwIfAborted();
  const config = { signal, withCredentials: true, headers: { 'X-Payday-Browser': '1', Authorization: null } };
  const prepared = await apiClient.post<ApiResponse<null>>('/auth/judge/prepare', {}, config);
  if (prepared.data.success !== true) throw new Error('Judge preparation failed');
  const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/judge/enter', {}, config);
  const next = readLoginData(data, 'Invalid judge response');
  if (next.tokenType !== 'Cookie') throw new Error('Invalid judge session');
  const confirmed = await restoreBrowserSession(signal);
  if (!confirmed?.demoInvite || confirmed.tokenType !== 'Cookie' || confirmed.user.id !== next.user.id) throw new Error('Judge session not confirmed');
  return { ...next, demoInvite: true };
}

// 학생 80명 동시 진입: 브라우저에서만 제한된 지터 재시도, 서버 동시 처리량·공동 정원 유지.
const STUDENT_RETRY_BUDGET_MS = 90_000;
const STUDENT_MAX_ATTEMPTS = 24;

function studentRetryable(error: unknown, entry: boolean) {
  if (!isAxiosError<ApiResponse<unknown>>(error)) return false;
  const status = error.response?.status;
  const code = error.response?.data?.error?.code;
  if (status === 429) return !code || code === 'SIGNUP_RATE_LIMIT';
  return entry && status === 503;
}

async function studentRetryWait(error: unknown, attempt: number, deadline: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const jitter = 1000 + Math.random() * Math.min(4000, 1000 * (attempt + 1));
  const raw = isAxiosError(error) ? error.response?.headers?.['retry-after'] : undefined;
  const seconds = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : 0;
  const delay = Math.max(jitter, seconds * 1000);
  if (Date.now() + delay >= deadline) throw error;
  await new Promise<void>((resolve, reject) => {
    const abort = () => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      reject(signal.reason);
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, delay);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}

async function retryStudent<T>(work: (attempt: number) => Promise<T>, signal: AbortSignal, deadline: number, entry: boolean): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      return await work(attempt);
    } catch (error) {
      if (attempt + 1 >= STUDENT_MAX_ATTEMPTS || !studentRetryable(error, entry)) throw error;
      await studentRetryWait(error, attempt, deadline, signal);
    }
  }
}

/** 학생 공통 QR: 심사위원 권한 없이 서버에서 발급한 독립 학생 세션만 복원한다. */
export async function enterStudent(signal: AbortSignal): Promise<LoginData> {
  const base = apiClient.defaults.baseURL || '/api/v1';
  if (!window.isSecureContext || window.location.protocol !== 'https:' ||
      new URL(base, window.location.href).origin !== window.location.origin) throw new Error('Secure same-origin connection required');
  const existing = await restoreBrowserSession(signal);
  if (existing?.student && !existing.demoInvite && existing.tokenType === 'Cookie') return existing;
  if (existing) throw new Error('Existing session conflict');
  signal.throwIfAborted();
  await logoutBrowserSession();
  signal.throwIfAborted();
  const config = { signal, withCredentials: true, headers: { 'X-Payday-Browser': '1', 'X-Payday-Student': '1', Authorization: null } };
  const deadline = Date.now() + STUDENT_RETRY_BUDGET_MS;
  const prepared = await retryStudent(() => apiClient.post<ApiResponse<null>>('/auth/student/prepare', {}, config), signal, deadline, false);
  if (prepared.data.success !== true) throw new Error('Student preparation failed');
  // 준비 쿠키를 새로 발급하지 않는다. 재시도 시 현재 세션을 다시 확인하고 동일 복구 자격으로 입장한다.
  let issuedId: string | undefined;
  return retryStudent(async attempt => {
    if (attempt > 0) {
      const current = await restoreBrowserSession(signal);
      if (current?.student && !current.demoInvite && current.tokenType === 'Cookie' &&
          (!issuedId || issuedId === current.user.id)) return current;
      if (current) throw new Error('Existing session conflict');
    }
    const { data } = await apiClient.post<ApiResponse<LoginData>>('/auth/student/enter', {}, config);
    const next = readLoginData(data, 'Invalid student response');
    if (next.tokenType !== 'Cookie' || next.demoInvite || (issuedId && issuedId !== next.user.id)) throw new Error('Invalid student session');
    issuedId = next.user.id;
    const confirmed = await restoreBrowserSession(signal);
    if (!confirmed?.student || confirmed.demoInvite || confirmed.tokenType !== 'Cookie' || confirmed.user.id !== next.user.id)
      throw new Error('Student session not confirmed');
    return { ...next, student: true };
  }, signal, deadline, true);
}
