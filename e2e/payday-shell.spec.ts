import { expect, test } from '@playwright/test';
import { expectBearer, stubLogin } from './auth-fixtures';

test('페이데이 공통 틀의 반응형과 홈 이동을 검증한다', async ({ page }) => {
  await stubLogin(page);
  await page.route('**/api/v1/dashboard', route => route.fulfill({json:{success:true,data:{hasPlan:false, currentSalaryId:null, pending:[], asOf:null}}}));
  await page.route('**/api/v1/calendar?*', route => route.fulfill({json:{success:true,data:{entries:[],days:[],month:'2026-12'}}}));
  await page.goto('/login');
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByLabel('비밀번호', { exact: true }).press('Enter');
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();

  // 실 화면 연결을 기다리는 대시보드 라우트에 기존 인증 세션으로 진입한다.
  await page.evaluate(() => {
    history.pushState({}, '', '/dashboard');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  for (const [width, height] of [[320, 568], [360, 640], [390, 693], [390, 844], [430, 932], [844, 390], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.payday-shell')).toHaveCSS('width', Math.min(width, 430) + 'px');
    await expect(page.getByRole('link', { name: '은행 홈으로' })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('link', { name: '은행 홈으로' }).click();
  await expect(page).toHaveURL('/');
});

test('은행 홈 복귀는 JWT를 유지하고 명시적 로그아웃은 세션을 종료한다', async ({ page }) => {
  const authRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/v1/auth/') && path !== '/api/v1/auth/profile') authRequests.push(path);
  });
  await stubLogin(page);
  await page.route('**/api/v1/auth/profile', route => route.fulfill({ json: { success: true, data: { userId: 'user_test', name: '테스트' }, error: null } }));
  await page.route('**/api/v1/entry', (route) => route.fulfill({
    json: { success: true, data: { next: 'CONNECT', completed: false }, error: null },
  }));
  await page.goto('/login');
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  const password = page.getByLabel('비밀번호', { exact: true });
  await password.fill('1234abcd@');
  await password.press('Enter');
  await expect(page).toHaveURL('/');

  for (let visit = 0; visit < 2; visit += 1) {
    await page.getByRole('link', { name: '전체 메뉴' }).click();
    await expect(page.locator('.menu-shell-user')).toHaveText('테스트님');
    await page.getByRole('link', { name: '우리WON 페이데이', exact: true }).first().click();
    await page.getByRole('button', { name: '페이데이 만나보기' }).click();
    if (visit === 0) {
      await page.getByRole('button', { name: '뒤로가기' }).click();
      await expect(page).toHaveURL('/payday/intro');
      await page.getByRole('button', { name: '페이데이 만나보기' }).click();
    }
    await page.getByRole('button', { name: '3번째 소개 보기' }).click();
    await expect(page.getByRole('article', { name: '3 / 3' })).toBeInViewport({ ratio: 0.95 });
    const bearer = expectBearer(page);
    await page.getByRole('button', { name: '약관 동의하기' }).click();
    await bearer;
    await expect(page).toHaveURL('/payday/consent');
    await page.getByRole('link', { name: '은행 홈으로' }).click();
    await expect(page).toHaveURL('/');
  }

  expect(authRequests).toEqual(['/api/v1/auth/session', '/api/v1/auth/login']);
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText(/로그인이 만료되었어요/)).toHaveCount(0);
  await page.goto('/payday/entry');
  await expect(page).toHaveURL('/login');
});

test('은행 홈 배너와 메뉴 UI는 선택되지 않고 검색 입력은 선택할 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubLogin(page);
  await page.route('**/api/v1/home/accounts', route => route.fulfill({ json: { success: true, data: { accounts: [{ productName: '테스트 입출금 계좌', maskedNumber: '****1234', balanceKrw: 100000, asOf: null }] }, error: null } }));
  await page.route('**/api/v1/auth/profile', route => route.fulfill({ json: { success: true, data: { userId: 'user_test', name: '테스트' }, error: null } }));
  await page.goto('/login');
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  const password = page.getByLabel('비밀번호', { exact: true });
  await password.fill('1234abcd@');
  await password.press('Enter');
  await expect(page).toHaveURL('/');
  const banner = page.locator('.home-feature-carousel');
  await expect(banner.locator('.home-feature-copy h2')).toHaveCSS('user-select', 'none');
  await expect(banner.locator('img').first()).toHaveAttribute('draggable', 'false');
  expect(await banner.locator('img').first().evaluate(image =>
    image.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true })),
  )).toBe(false);
  await expect(page.locator('.home-account-number')).toHaveCSS('user-select', 'auto');
  await expect(page.locator('.home-account-balance strong')).toHaveCSS('user-select', 'auto');
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page.locator('.menu-recent-heading h2')).toHaveCSS('user-select', 'none');
  await page.locator('.menu-search-entry').click();
  await expect(page.locator('#menu-query')).toHaveCSS('user-select', 'text');
});
