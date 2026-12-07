import { pushApi, PushRequestError, type PushSubscriptionInput } from '../api/push';

const DEVICE_KEY = 'payday-push-device-v1';
const OWNER_KEY = 'payday-push-owner-v1';
const REVOKE_KEY = 'payday-push-revoke-pending-v1';
const revokeKey = (deviceId: string) => `${REVOKE_KEY}:${deviceId}`;
const revocationPending = (deviceId: string) => localStorage.getItem(revokeKey(deviceId)) === '1' || localStorage.getItem(REVOKE_KEY) === deviceId;
function clearRevocation(deviceId: string) {
  localStorage.removeItem(revokeKey(deviceId));
  if (localStorage.getItem(REVOKE_KEY) === deviceId) localStorage.removeItem(REVOKE_KEY);
}
let generation = 0;
let cleanup: Promise<void> = Promise.resolve();

export function pushEnvironment() {
  return import.meta.env.PROD && window.self === window.top && window.isSecureContext
    && 'serviceWorker' in navigator && typeof crypto.randomUUID === 'function';
}

export function supportsSystemPush() {
  return pushEnvironment() && 'PushManager' in window && 'Notification' in window;
}

async function withDeviceLock<T>(task: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request('payday-push-device', task);
  // Older browsers cannot safely coordinate subscription mutations across tabs.
  throw new Error('이 브라우저에서는 기기 알림 설정을 지원하지 않아요.');
}

export async function preparePushDevice(userId: string, token: string) {
  if (!pushEnvironment()) return null;
  await cleanup;
  try { return await withDeviceLock(async () => {
    const oldOwner = localStorage.getItem(OWNER_KEY);
    const oldDevice = localStorage.getItem(DEVICE_KEY);
    if (oldDevice && (oldOwner !== userId || revocationPending(oldDevice))) {
      generation += 1;
      if (supportsSystemPush()) {
        const worker = await navigator.serviceWorker.getRegistration('/');
        const subscription = await worker?.pushManager.getSubscription();
        if (subscription && !await subscription.unsubscribe()) return null;
      }
      // 동일 고객 재로그인 시 이전 서버 구독도 해제한 뒤 새 기기를 준비한다.
      if (oldOwner === userId && revocationPending(oldDevice)) {
        const result = await pushApi.unsubscribe(token, oldDevice);
        if (!result.success) return null;
      }
      localStorage.removeItem(DEVICE_KEY);
      clearRevocation(oldDevice);
    }
    localStorage.setItem(OWNER_KEY, userId);
    return getDeviceId();
  }); } catch { return null; }
}

export function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function decodeVapidKey(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')), char => char.charCodeAt(0));
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error('잘못된 푸시 공개키');
  return bytes;
}

export function subscriptionInput(deviceId: string, subscription: Pick<PushSubscription, 'toJSON' | 'expirationTime'>): PushSubscriptionInput {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error('구독 정보 확인 실패');
  return { deviceId, endpoint: json.endpoint, expirationTime: subscription.expirationTime,
    keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

async function registration() {
  const ready = await navigator.serviceWorker.getRegistration('/');
  if (!ready?.active) throw new Error('앱 설치 준비 중이에요. 잠시 후 다시 시도해 주세요.');
  return ready;
}

export async function enableDevicePush(token: string, deviceId: string, publicKey: string, signal: AbortSignal) {
  if (!supportsSystemPush()) throw new Error('이 기기에서는 푸시 알림을 지원하지 않아요.');
  const epoch = generation;
  // iOS 등에서는 권한 요청을 사용자 클릭 안에서 시작해야 한다.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('기기의 알림 권한을 허용해 주세요.');
  await cleanup;
  return withDeviceLock(async () => {
  if (localStorage.getItem(DEVICE_KEY) !== deviceId || revocationPending(deviceId)) throw new Error('알림 등록 취소');
  if (signal.aborted || generation !== epoch) throw new Error('알림 등록 취소');
  const worker = await registration();
  let subscription = await worker.pushManager.getSubscription();
  const key = decodeVapidKey(publicKey);
  const current = subscription?.options.applicationServerKey;
  if (subscription && (!current || new Uint8Array(current).length !== key.length ||
    new Uint8Array(current).some((byte, index) => byte !== key[index]))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  if (signal.aborted || generation !== epoch) throw new Error('알림 등록 취소');
  const created = !subscription;
  subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  let submitted = false;
  try {
    if (signal.aborted || generation !== epoch) throw new Error('알림 등록 취소');
    const input = subscriptionInput(deviceId, subscription);
    submitted = true;
    const result = await pushApi.subscribe(token, input, signal);
    if (!result.success || signal.aborted || generation !== epoch) throw new Error('알림 등록 실패');
  } catch (error) {
    // 응답 유실은 서버 등록이 성공했을 수도 있으므로 동일 구독을 유지한다.
    if (created && (!submitted || (error instanceof PushRequestError && [400, 401, 403, 404, 422, 429].includes(error.status)))) await subscription.unsubscribe().catch(() => false);
    throw error;
  }
  });
}

async function disableLocked(token: string, deviceId: string, signal?: AbortSignal) {
  // 서버 인증이 만료되거나 요청이 취소되어도 브라우저 구독은 반드시 해제한다.
  const outcomes = await Promise.allSettled([
    pushApi.unsubscribe(token, deviceId, signal).then(result => { if (!result.success) throw new Error('구독 해제 실패'); }),
    (async () => {
      if (!supportsSystemPush() || localStorage.getItem(DEVICE_KEY) !== deviceId) return;
      const worker = await navigator.serviceWorker.getRegistration('/');
      const sub = await worker?.pushManager.getSubscription();
      if (sub && !await sub.unsubscribe()) throw new Error('기기 구독 해제 실패');
    })(),
  ]);
  if (outcomes.some(outcome => outcome.status === 'rejected')) throw new Error('알림을 해제하지 못했어요. 다시 시도해 주세요.');
}

export async function disableDevicePush(token: string, deviceId: string) {
  return withDeviceLock(() => disableLocked(token, deviceId));
}

// 명시적 로그아웃/계정 변경에만 실행. 페이지 종료·새로고침은 구독을 유지한다.
export async function revokePushDevice(token: string, userId: string, signal?: AbortSignal) {
  if (!pushEnvironment()) return;
  // 잠금 대기 중 로그아웃/페이지 종료가 발생하더라도 해당 기기의 해제 표식을 보존한다.
  if (localStorage.getItem(OWNER_KEY) !== userId) return;
  const deviceId = localStorage.getItem(DEVICE_KEY);
  if (!deviceId) return;
  localStorage.setItem(revokeKey(deviceId), '1');
  generation += 1;
  const previous = cleanup;
  const task = previous.then(() => withDeviceLock(async () => {
    // 대기 중 다른 계정이 새 기기를 등록했다면 절대 해제하지 않는다.
    if (localStorage.getItem(OWNER_KEY) !== userId || localStorage.getItem(DEVICE_KEY) !== deviceId) {
      clearRevocation(deviceId);
      return;
    }
    await disableLocked(token, deviceId, signal);
    localStorage.removeItem(DEVICE_KEY);
    localStorage.removeItem(OWNER_KEY);
    clearRevocation(deviceId);
  }));
  // 실패한 서버/브라우저 해제의 표식은 다음 세션에서 재확인한다.
  cleanup = task.catch(() => undefined);
  await task;
}
