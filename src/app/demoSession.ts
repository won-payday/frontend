// 금융정보, 인증 토큰, 고객 입력값은 저장하지 않는다. 탭의 합성 식별자만 저장한다.
export const DEMO_STORAGE_PREFIX = 'payday-demo:';
const ID_KEY = DEMO_STORAGE_PREFIX + 'identity';

function newIdentity() {
  return 'demo-' + (typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join(''));
}

export function readDemoIdentity(): string {
  try {
    const existing = sessionStorage.getItem(ID_KEY);
    if (existing && /^demo-[a-f0-9-]{32,36}$/i.test(existing)) return existing;
    const id = newIdentity();
    sessionStorage.setItem(ID_KEY, id);
    return id;
  } catch {
    // 저장소가 차단되어도 이 문서에서만 체험할 수 있다.
    return newIdentity();
  }
}

export function resetDemoStorage() {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(DEMO_STORAGE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch { /* 저장소가 차단된 경우에도 문서 재시작으로 메모리 상태를 폐기한다. */ }
}
