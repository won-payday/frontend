export type IosInstallBrowser = 'safari' | 'chrome' | 'other';
type BrowserInfo = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>;

/** iPadOS의 데스크톱 UA도 포함한다. 감지는 안내 선택용이며 권한 판정에 사용하지 않는다. */
export function getIosInstallBrowser({ userAgent, platform, maxTouchPoints }: BrowserInfo): IosInstallBrowser | null {
  const ios = /iPhone|iPad|iPod/i.test(userAgent) ||
    ((platform === 'MacIntel' || /Macintosh/i.test(userAgent)) && maxTouchPoints > 1);
  if (!ios) return null;
  if (/KAKAOTALK|KakaoTalk|NAVER\s*\(|Instagram|FBAN|FBAV|FB_IAB|Line\/|GSA\/|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser/i.test(userAgent)) return 'other';
  if (/CriOS\//i.test(userAgent)) return 'chrome';
  if (/Version\//i.test(userAgent) && /Safari\//i.test(userAgent)) return 'safari';
  return 'other';
}
