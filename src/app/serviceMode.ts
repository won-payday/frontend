export type DocumentMode = 'demo' | 'judge' | 'student' | 'real';

export function getDocumentMode(pathname: string): DocumentMode {
  if (/^\/demo(?:\/|$)/i.test(pathname)) return 'demo';
  if (/^\/judge(?:\/|$)/i.test(pathname)) return 'judge';
  if (/^\/student(?:\/|$)/i.test(pathname)) return 'student';
  return 'real';
}

// PC 휴대폰 프레임에서도 브라우저 주소/뒤로가기는 바깥 문서 기준이다.
export function getRouterWindow(): Window {
  return window.frameElement?.hasAttribute('data-payday-phone-frame') ? window.parent : window;
}

// URL만 바꿔 기존 Mock 문서의 API 차단을 해제할 수 없게 진입 모드를 보존한다.
const initialDemo = typeof window !== 'undefined' &&
  (getDocumentMode(window.location.pathname) === 'demo' || getDocumentMode(getRouterWindow().location.pathname) === 'demo');

export function isDemoDocument(): boolean {
  return initialDemo || (typeof window !== 'undefined' &&
    (getDocumentMode(window.location.pathname) === 'demo' || getDocumentMode(getRouterWindow().location.pathname) === 'demo'));
}

export function assertRealApiAllowed() {
  if (isDemoDocument()) throw new Error('학생용 체험에서는 실제 API를 호출할 수 없어요.');
}
