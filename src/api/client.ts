import axios from 'axios';
import { assertRealApiAllowed, isDemoDocument } from '../app/serviceMode';
export interface ApiError { code?: string; message?: string; executionId?: string }
export interface ApiResponse<T> { success: boolean; data: T | null; error: ApiError | null }
export const apiClient = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1', timeout: 15000, headers: { Accept: 'application/json', 'X-Payday-Browser': '1' } });
const transport = axios.getAdapter(apiClient.defaults.adapter);
let pendingRequests = 0;
let pendingExecutionWrites = 0;
const activityListeners = new Set<() => void>();

export const apiActivity = {
  isPending: () => pendingRequests > 0,
  isExecutionPending: () => pendingExecutionWrites > 0,
  subscribe(listener: () => void) {
    activityListeners.add(listener);
    return () => { activityListeners.delete(listener); };
  },
};

function updatePendingRequests(delta: number) {
  const wasPending = apiActivity.isPending();
  pendingRequests += delta;
  if (wasPending !== apiActivity.isPending()) {
    activityListeners.forEach((listener) => listener());
  }
}

apiClient.defaults.adapter = async (config) => {
  // 실제 토큰/쿠키를 운반하는 전송 어댑터에 도달하기 전에 차단한다.
  if (isDemoDocument()) {
    // Local-only dispatcher. No fallback to the real transport, including unsupported requests.
    const { demoAdapter } = await import('../features/demo/demoAdapter');
    return demoAdapter(config);
  }
  assertRealApiAllowed();
  const execution = config.method?.toLowerCase() === 'post' && /\/plans\/[^/]+\/items\/[^/]+\/executions$/.test(config.url ?? '');
  if (execution) { pendingExecutionWrites += 1; activityListeners.forEach(listener => listener()); }
  updatePendingRequests(1);
  try {
    return await transport(config);
  } finally {
    if (execution) { pendingExecutionWrites -= 1; activityListeners.forEach(listener => listener()); }
    updatePendingRequests(-1);
  }
};

export async function getApiData<T>(path: string, signal?: AbortSignal): Promise<T> { const { data } = await apiClient.get<ApiResponse<T>>(path, { signal }); if (data?.success !== true || data.data == null) throw new Error(data?.error?.message || '데이터를 불러오지 못했어요.'); return data.data; }

type ApiSession = { accessToken: string; onExpired: () => void };
let apiSession: ApiSession | null = null;
const requestSessions = new WeakMap<object, ApiSession>();

export function setApiSession(session: ApiSession | null) {
  apiSession = session;
}

function isProtectedPath(url?: string) {
  return Boolean(url?.startsWith('/') && !url.startsWith('//') && url !== '/auth/login' && url !== '/auth/signup' && url !== '/auth/session' && url !== '/auth/logout' && url !== '/auth/judge/prepare' && url !== '/auth/judge/enter' && url !== '/auth/student/prepare' && url !== '/auth/student/enter');
}

apiClient.interceptors.request.use((request) => {
  if (!isDemoDocument() && apiSession && isProtectedPath(request.url)) {
    requestSessions.set(request, apiSession);
    if (apiSession.accessToken) request.headers.set('Authorization', `Bearer ${apiSession.accessToken}`);
  }
  return request;
}, undefined, { synchronous: true });

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && apiSession
    && isProtectedPath(error.config?.url)
    && error.config && requestSessions.get(error.config) === apiSession) {
    apiSession.onExpired();
  }
  return Promise.reject(error);
});
