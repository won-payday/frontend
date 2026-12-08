import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, X } from 'lucide-react';
import { pushApi, PushRequestError, type PushConfig, type SalaryNotification } from '../api/push';
import { disableDevicePush, enableDevicePush, preparePushDevice, pushEnvironment, supportsSystemPush } from './pushDevice';
import './push.css';

export const PUSH_ENTRY = '/payday/entry?fromPush=1';
export const HEARTBEAT_INTERVAL_MS = 5000;

export function PushNavigation() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!pushEnvironment()) return;
    const receive = (event: MessageEvent) => {
      if (event.data?.type === 'PAYDAY_PUSH_OPEN' && event.source instanceof ServiceWorker) {
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        navigate(PUSH_ENTRY);
      }
    };
    navigator.serviceWorker.addEventListener('message', receive);
    return () => navigator.serviceWorker.removeEventListener('message', receive);
  }, [navigate, queryClient]);
  return null;
}

export function PushNotifications({ token, userId }: { token: string; userId: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [toast, setToast] = useState<SalaryNotification | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [configError, setConfigError] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);
  const seen = useRef(new Set<string>());
  const offered = useRef(new Set<string>());
  const ack = useRef(new Set<string>());
  const action = useRef<AbortController | null>(null);
  const refresh = useRef<() => void>(() => undefined);
  const isDashboard = location.pathname === '/dashboard';
  const [settingsHost, setSettingsHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSettingsHost(isDashboard ? document.getElementById('payday-device-settings') : null);
  }, [isDashboard]);

  useEffect(() => {
    if (!pushEnvironment()) return;
    let id: string | null = null;
    const clientId = crypto.randomUUID();
    const controller = new AbortController();
    let timer: number | undefined;
    let inFlight = false;
    let enabled = false;
    let active = false;
    let sequence = 0;
    let rerun = false;

    function inactive() {
      active = false;
      window.clearTimeout(timer);
      if (enabled && id && !controller.signal.aborted) {
        void pushApi.heartbeat(token, {
          deviceId: id, clientId, sequence: ++sequence, active: false, acknowledgedNotificationIds: [...ack.current].slice(0, 100),
        }, undefined, true).catch(() => undefined);
      }
    }
    async function tick() {
      window.clearTimeout(timer);
      if (!enabled || !id || controller.signal.aborted || document.visibilityState !== 'visible') return;
      if (inFlight) { active = true; rerun = true; return; }
      inFlight = true;
      active = true;
      const sentAck = [...ack.current].slice(0, 100);
      try {
        const result = await pushApi.heartbeat(token, {
          deviceId: id, clientId, sequence: ++sequence, active: true, acknowledgedNotificationIds: sentAck,
        }, controller.signal);
        if (controller.signal.aborted) return;
        sentAck.forEach(item => ack.current.delete(item));
        setSubscribed(result.subscribed === true);
        setNotificationsEnabled(result.notificationsEnabled === true);
        if (result.notificationsEnabled !== true) setToast(null);
        if (active && document.visibilityState === 'visible' && result.notificationsEnabled === true && Array.isArray(result.notifications)) {
          for (const item of result.notifications) {
            if (item.type !== 'SALARY_DEPOSIT' || typeof item.notificationId !== 'string' || !item.notificationId) continue;
            if (seen.current.has(item.notificationId)) { ack.current.add(item.notificationId); continue; }
            // 한 번에 한 건만 표시한다. 다음 알림은 다음 heartbeat에서 전달받는다.
            setToast(previous => {
              return previous?.notificationId === item.notificationId ? previous : item;
            });
            // 수신 즉시 배너 데이터를 갱신하되 같은 이벤트로 반복 금융 조회하지 않는다.
            if (!offered.current.has(item.notificationId)) {
              offered.current.add(item.notificationId);
              void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            }
            break;
          }
        }
      } catch (cause) {
        // 신규 등록 한도/소유권 오류를 5초마다 반복하지 않는다.
        if (cause instanceof PushRequestError && [401, 403, 429].includes(cause.status)) {
          enabled = false;
          setToast(null);
          setConfig(null);
          setConfigError(true);
        }
        // 선택 기능 오류는 기존 화면이나 세션에 영향을 주지 않는다.
      } finally {
        inFlight = false;
        if (enabled && active && !controller.signal.aborted && document.visibilityState === 'visible') {
          timer = window.setTimeout(() => void tick(), rerun ? 0 : HEARTBEAT_INTERVAL_MS);
        }
        rerun = false;
      }
    }
    function visibility() {
      if (document.visibilityState === 'visible') void tick();
      else inactive();
    }
    refresh.current = () => void tick();
    void pushApi.config(token, controller.signal).then(async result => {
      if (controller.signal.aborted || result.enabled !== true) return;
      id = await preparePushDevice(userId, token);
      if (controller.signal.aborted) return;
      if (!id) { setConfigError(true); return; }
      enabled = true;
      setConfig(result);
      setDeviceId(id);
      visibility();
    }).catch(() => { if (!controller.signal.aborted) setConfigError(true); });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', inactive);
    window.addEventListener('pageshow', visibility);
    return () => {
      inactive();
      controller.abort();
      const cancelled = action.current;
      cancelled?.abort();
      action.current = null;
      if (cancelled) queueMicrotask(() => { if (!action.current) setBusy(false); });
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', inactive);
      window.removeEventListener('pageshow', visibility);
      refresh.current = () => undefined;
    };
  }, [token, userId, queryClient, configAttempt]);

  // 수신 확인은 화면에 실제 반영된 이후 다음 heartbeat에서 전달한다.
  useEffect(() => {
    if (!toast) return;
    if (!isDashboard) {
      if (seen.current.has(toast.notificationId)) { const clear = window.setTimeout(() => setToast(null), 0); return () => window.clearTimeout(clear); }
      return;
    }
    let timer: number | undefined;
    function acknowledgeVisible() {
      if (!toast || document.visibilityState !== 'visible' || timer !== undefined) return;
      seen.current.add(toast.notificationId);
      ack.current.add(toast.notificationId);
      refresh.current();
      timer = window.setTimeout(() => setToast(null), 8000);
    }
    acknowledgeVisible();
    document.addEventListener('visibilitychange', acknowledgeVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', acknowledgeVisible);
    };
  }, [toast, isDashboard]);

  async function changeSubscription() {
    if (!deviceId || busy || action.current || !config?.vapidPublicKey) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setError('');
    try {
      if (subscribed) await disableDevicePush(token, deviceId);
      else await enableDevicePush(token, deviceId, config.vapidPublicKey, controller.signal);
      if (!controller.signal.aborted) {
        setSubscribed(!subscribed);
        refresh.current();
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : '알림 설정을 변경하지 못했어요.');
        refresh.current();
      }
    } finally {
      if (action.current === controller) {
        action.current = null;
        setBusy(false);
      }
    }
  }

  if (!config) return configError && isDashboard && settingsHost ? createPortal(<aside className="payday-push-settings" role="status"><span>기기 알림 설정을 확인하지 못했어요.</span><button type="button" onClick={() => { setConfigError(false); setConfigAttempt(value => value + 1); }}>다시 확인</button></aside>, settingsHost) : null;
  const showSettings = location.pathname === '/dashboard' && supportsSystemPush() && !!config.vapidPublicKey && (notificationsEnabled || subscribed);
  return <>
    {showSettings && settingsHost && createPortal(<aside className="payday-push-settings" aria-label="기기 푸시 알림 설정">
      <span className="payday-push-label"><Bell size={17} aria-hidden="true" />기기 푸시 알림</span>
      <button type="button" disabled={busy} onClick={() => void changeSubscription()}>
        {busy ? '알림 설정 중…' : subscribed ? '이 기기 푸시 끄기' : '이 기기 푸시 켜기'}
      </button>
      {error && <p role="status">{error}</p>}
    </aside>, settingsHost)}
    {isDashboard && toast && <aside className="payday-push-toast" role="status">
      <button className="payday-push-message" type="button" onClick={() => {
        setToast(null);
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        navigate(PUSH_ENTRY);
      }}>
        <Bell size={22} aria-hidden="true" />
        <span><strong>월급이 들어왔어요!</strong><small>이번 달 월급을 나눠볼까요?</small></span>
      </button>
      <button className="payday-push-close" type="button" aria-label="급여 알림 닫기" onClick={() => setToast(null)}><X size={20} /></button>
    </aside>}
  </>;
}
