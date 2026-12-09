// 비밀값·고객 ID 없이 로그아웃 재시도 여부만 탭에 기록한다.
const KEY = 'payday-logout-pending';
export function isLogoutPending() {
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
}
export function markLogoutPending(pending: boolean) {
  try {
    if (pending) sessionStorage.setItem(KEY, '1');
    else sessionStorage.removeItem(KEY);
  } catch { /* 저장소를 사용할 수 없으면 현재 화면에서 재시도한다. */ }
}
