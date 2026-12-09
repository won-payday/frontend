export type IosInstallBrowser = 'safari' | 'chrome' | 'other';
type BrowserInfo = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>;

/** iPadOS의 데스크톱 UA도 포함한다. 감지는 안내 선택용이며 권한 판정에 사용하지 않는다. */
export function getIosInstallBrowser({ userAgent, platform, maxTouchPoints }: BrowserInfo): IosInstallBrowser | null {
  const ios = /iPhone|iPad|iPod/i.test(userAgent) ||
    ((platform === 'MacIntel' || /Macintosh/i.test(userAgent)) && maxTouchPoints > 1);
  if (!ios) return null;
  // 알려진 다른 브라우저/앱 표식을 Safari·Chrome 호환 토큰보다 먼저 검사한다.
  // 앱마다 UA가 달라질 수 있으므로 완전한 인앱 식별을 보장하지 않는다.
  if (/KAKAOTALK|KakaoTalk|NAVER\s*\(|Instagram|FBAN|FBAV|FB_IAB|Line\/|GSA\/|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser|Whale\/|DaumApps(?:\/|\b)|BAND\//i.test(userAgent)) return 'other';
  if (/CriOS\//i.test(userAgent)) return 'chrome';
  if (/Version\//i.test(userAgent) && /Safari\//i.test(userAgent)) return 'safari';
  return 'other';
}
