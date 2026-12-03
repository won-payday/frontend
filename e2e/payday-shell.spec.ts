import { expect, test } from '@playwright/test';

test('페이데이 공통 틀의 반응형과 로그아웃을 검증한다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();

  // 실 화면 연결을 기다리는 대시보드 라우트에 기존 인증 세션으로 진입한다.
  await page.evaluate(() => {
    history.pushState({}, '', '/dashboard');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  for (const [width, height] of [[320, 568], [360, 640], [390, 693], [430, 932], [844, 390], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.payday-shell')).toHaveCSS('width', Math.min(width, 430) + 'px');
    await expect(page.getByRole('button', { name: '로그아웃' })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
