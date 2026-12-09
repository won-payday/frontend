import { describe, expect, it } from 'vitest';
import { getIosInstallBrowser } from './iosInstall';

const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const chrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.48 Mobile/15E148 Safari/604.1';
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
describe('iOS 설치 브라우저 구분', () => {
  it.each([
    [safari, 'iPhone', 5, 'safari'],
    [chrome, 'iPhone', 5, 'chrome'],
    [mac, 'MacIntel', 5, 'safari'],
    [mac, 'MacIntel', 0, null],
    [safari + ' KAKAOTALK/26.0', 'iPhone', 5, 'other'],
    [safari.replace(' Mobile/', ' Whale/1.8.1.2328 Mobile/'), 'iPhone', 5, 'other'],
    [safari + ' daumapps/5.16.0', 'iPhone', 5, 'other'],
    [safari + ' BAND/9.5.1', 'iPhone', 5, 'other'],
    [chrome + ' DaumApps/5.16.0', 'iPhone', 5, 'other'],
    [chrome.replace('CriOS/', 'FxiOS/'), 'iPhone', 5, 'other'],
    [safari.replace('Version/26.0 ', ''), 'iPhone', 5, 'other'],
    ['Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36', 'Linux armv8l', 5, null],
  ] as const)('브라우저 환경 %s의 안내 종류를 판별한다', (userAgent, platform, maxTouchPoints, expected) => {
    expect(getIosInstallBrowser({ userAgent, platform, maxTouchPoints })).toBe(expected);
  });
});
