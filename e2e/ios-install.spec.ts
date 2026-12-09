import { expect, test, type Page } from '@playwright/test';

const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const chrome = safari.replace('Version/26.0', 'CriOS/141.0.7390.48');
const safari18 = safari.replace('OS 26_0', 'OS 18_7').replace('Version/26.0', 'Version/18.7');
const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const android = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';

async function prepare(page: Page, userAgent: string, platform = 'iPhone', standalone = false) {
  const requests: string[] = [];
  await page.addInitScript(({ userAgent, platform, standalone }) => {
    Object.defineProperties(navigator, {
      userAgent: { configurable: true, get: () => userAgent },
      platform: { configurable: true, get: () => platform },
      maxTouchPoints: { configurable: true, get: () => 5 },
      standalone: { configurable: true, get: () => standalone },
    });
  }, { userAgent, platform, standalone });
  await page.route(url => url.pathname === '/api' || url.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(route.request().method() + ' ' + path);
    return path === '/api/v1/auth/session'
      ? route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } })
      : route.abort();
  });
  return () => {
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every(value => value === 'GET /api/v1/auth/session')).toBe(true);
  };
}

for (const [browser, ua] of [['Safari', safari], ['Chrome', chrome]] as const) {
  test('iOS ' + browser + ' 설치 가이드와 기존 진입 유지', async ({ page }, info) => {
    const verify = await prepare(page, ua);
    for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/judge/');
      const install = page.getByRole('button', { name: '앱 설치하기' });
      const guide = page.getByRole('dialog', { name: '앱 설치 방법' });
      await expect(install).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: '브라우저에서 계속하기' })).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.ios-entry-copy')).toContainText('홈 화면에 앱을 추가하고');
      await expect(guide).toHaveCount(0);
      await page.screenshot({ path: info.outputPath('brand-ios-entry-' + browser.toLowerCase() + '-' + width + 'x' + height + '.png') });
      await install.click();
      await expect(install).toHaveAttribute('aria-expanded', 'true');
      await expect(guide).toBeVisible();
      await expect(guide).toContainText('iPhone · iPad · ' + browser);
      await expect(guide.getByRole('group', { name: '설치 안내 브라우저' })).toHaveCount(0);
      await expect(guide.getByRole('button', { name: 'Safari', exact: true })).toHaveCount(0);
      await expect(guide.getByRole('button', { name: 'Chrome', exact: true })).toHaveCount(0);
      await expect(guide).not.toContainText(browser === 'Safari' ? '주소창 오른쪽' : '간결한 탭');
      await expect(guide).toContainText(browser === 'Safari' ? '간결한 탭' : '주소창 오른쪽');
      await expect(guide).toContainText('‘웹 앱으로 열기’가 있다면 활성화 후 추가');
      await expect(guide).toContainText('홈 화면에서 페이데이 실행');
      await expect(guide.locator('li')).toHaveCount(3);
      await expect(guide.getByRole('button', { name: '확인했어요' })).toBeInViewport({ ratio: 1 });
      expect(await guide.evaluate(node => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
      await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-judge.webmanifest');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.screenshot({ path: info.outputPath('brand-ios-' + browser.toLowerCase() + '-' + width + 'x' + height + '.png'), fullPage: true });
      if (browser === 'Safari') {
        await expect(guide).toContainText('안 보이면 ‘더 보기’를 누르세요.');
        await expect(guide).toContainText('그래도 없으면 ‘동작 편집’에서 추가하세요.');
        await expect(guide).toContainText('iOS 26');
        await expect(guide).toContainText('iOS 18');
        await expect(guide).toContainText('상단/하단 탭');
        await expect(guide).not.toContainText('Safari에서 설치');
      } else {
        await expect(guide).toContainText('Safari에서 설치');
        await expect(guide).not.toContainText('더 보기');
        await expect(guide).not.toContainText('동작 편집');
      }
      await guide.getByRole('button', { name: '확인했어요' }).click();
      await expect(guide).toHaveCount(0);
      await expect(install).toBeFocused();
      const continueBrowser = page.getByRole('button', { name: '브라우저에서 계속하기' });
      await expect(continueBrowser).toBeVisible();
      await continueBrowser.click();
      const confirmation = page.getByRole('dialog', { name: '브라우저 체험 확인' });
      await expect(confirmation).toContainText('계정이 달라져');
      await expect(confirmation).toContainText('체험 기록이 이어지지 않을 수 있어요');
      await page.screenshot({ path: info.outputPath('brand-ios-confirm-' + browser.toLowerCase() + '-' + width + 'x' + height + '.png') });
      await expect(confirmation.getByRole('button', { name: '설치하지 않고 시작하기' })).toBeVisible();
      await confirmation.getByRole('button', { name: '취소' }).click();
      await expect(confirmation).toHaveCount(0);
      await expect(continueBrowser).toBeFocused();
    }
    verify();
  });
}

test('iOS 18 Safari에서도 기존 공유 버튼과 먼저 설치하는 안내를 표시한다', async ({ page }, info) => {
  const verify = await prepare(page, safari18);
  await page.goto('/judge/');
  await page.getByRole('button', { name: '앱 설치하기' }).click();
  const guide = page.getByRole('dialog', { name: '앱 설치 방법' });
  await expect(guide).toContainText('iOS 18');
  await expect(guide).toContainText('상단/하단 탭');
  await expect(guide.getByRole('group', { name: '설치 안내 브라우저' })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('brand-ios-safari18.png'), fullPage: true });
  verify();
});

test('iPad 데스크톱 UA 및 인앱 브라우저에 적절한 안내를 제공한다', async ({ page }) => {
  const verify = await prepare(page, ipad, 'MacIntel');
  await page.goto('/judge/');
  await page.getByRole('button', { name: '앱 설치하기' }).click();
  const guide = page.getByRole('dialog', { name: '앱 설치 방법' });
  await expect(guide).toContainText('iPhone · iPad · Safari');
  await expect(guide.getByRole('group', { name: '설치 안내 브라우저' })).toHaveCount(0);
  await expect(guide).toContainText('간결한 탭');
  verify();
});

test('iOS 인앱 브라우저는 외부 브라우저 안내와 수동 선택을 제공한다', async ({ page }) => {
  const verify = await prepare(page, safari + ' KAKAOTALK/26.0');
  await page.goto('/judge/');
  await page.getByRole('button', { name: '앱 설치하기' }).click();
  await expect(page.getByText(/Safari 또는 Chrome에서 다시 열어/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Safari', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Chrome', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Chrome', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/주소창 오른쪽의 공유 버튼/)).toBeVisible();
  await page.getByRole('button', { name: 'Safari', exact: true }).click();
  await expect(page.getByText(/간결한 탭/)).toBeVisible();
  verify();
});

test('Android는 기존 beforeinstallprompt를 호출한다', async ({ page }) => {
  const verify = await prepare(page, android, 'Linux armv8l');
  await page.goto('/judge/');
  await expect(page.getByRole('button', { name: '브라우저에서 계속하기' })).toBeVisible();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperty(event, 'prompt', { value: async () => { document.documentElement.dataset.installPromptCalled = 'true'; } });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: '앱 설치하기' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-install-prompt-called', 'true');
  await expect(page.getByRole('dialog', { name: '앱 설치 방법' })).toHaveCount(0);
  verify();
});

test('설치된 iOS 앱은 설치 안내 대신 기존 자동 진입으로 진행한다', async ({ page }) => {
  const verify = await prepare(page, safari, 'iPhone', true);
  await page.goto('/judge/');
  // 테스트 Vite는 HTTP이므로 실제 계정 발급은 차단된다. 기존 자동 진입 시도/재시도 UI만 확인한다.
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
  await expect(page.getByRole('button', { name: '앱 설치하기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '브라우저에서 계속하기' })).toHaveCount(0);
  verify();
});
