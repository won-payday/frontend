import type { ApiResponse } from './client';
import { assertRealApiAllowed } from '../app/serviceMode';

// 백엔드 신규 계약: 기존 API와 동일한 JWT 및 응답 envelope 사용.
// 선택 기능이므로 일반 API의 전역 로딩/401 로그아웃 인터셉터와 분리한다.
export type PushConfig = { enabled: boolean; inAppEnabled?: boolean; vapidPublicKey: string | null };
// 구버전 서버는 enabled만 제공하므로 기존 동작을 유지한다.
export function shouldStartHeartbeat(config: PushConfig): boolean {
  return config.inAppEnabled === true || config.enabled === true;
}
export type PushSubscriptionInput = {
  deviceId: string;
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
};
export type SalaryNotification = { notificationId: string; type: 'SALARY_DEPOSIT' };
export type HeartbeatInput = {
  deviceId: string;
  clientId: string;
  // 동일 clientId 내 역순 도착한 heartbeat는 서버에서 무시한다.
  sequence: number;
  active: boolean;
  acknowledgedNotificationIds: string[];
};
export type HeartbeatResult = {
  notificationsEnabled: boolean;
  subscribed: boolean;
  notifications: SalaryNotification[];
};
type MutationResult = { success: boolean };

export class PushRequestError extends Error {
  constructor(readonly status: number) {
    super(status === 429 ? '알림 등록 한도에 도달했어요. 나중에 다시 시도해 주세요.' : status === 403 ? '이 기기의 알림 등록 정보를 확인해 주세요.' : '알림 서버 연결 실패');
  }
}

async function request<T>(token: string, path: string, method: string, body?: unknown, signal?: AbortSignal, keepalive = false): Promise<T> {
  assertRealApiAllowed();
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(abort, 4000);
  try {
    const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
    const response = await fetch(base + path, {
      method, signal: controller.signal, keepalive, cache: 'no-store',
      credentials: 'same-origin',
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'X-Payday-Browser': '1', Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new PushRequestError(response.status);
    const envelope: ApiResponse<T> = await response.json();
    if (envelope.success !== true || envelope.data == null) throw new Error('알림 요청 실패');
    return envelope.data;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export const pushApi = {
  config: (token: string, signal?: AbortSignal) => request<PushConfig>(token, '/push/config', 'GET', undefined, signal),
  subscribe: (token: string, input: PushSubscriptionInput, signal?: AbortSignal) =>
    request<MutationResult>(token, '/push/subscriptions', 'PUT', input, signal),
  unsubscribe: (token: string, deviceId: string, signal?: AbortSignal) =>
    request<MutationResult>(token, '/push/subscriptions/' + encodeURIComponent(deviceId), 'DELETE', undefined, signal, true),
  heartbeat: (token: string, input: HeartbeatInput, signal?: AbortSignal, keepalive = false) =>
    request<HeartbeatResult>(token, '/notifications/heartbeat', 'POST', input, signal, keepalive),
};
