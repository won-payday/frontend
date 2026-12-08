import { test, expect } from '@playwright/test';

test('공개 체험은 로그인 없이 시작하고 직접 링크, 새로고침, 초기화에서 실제 API를 호출하지 않는다', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url()); });
  await page.route('**/api/**', route => route.abort());
  await page.goto('/demo');
  await expect(page.getByLabel('학생용 체험 안내')).toBeVisible();
  await expect(page.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page).toHaveURL(/\/demo\/menu$/);
  await page.reload();
  await expect(page.getByLabel('학생용 체험 안내')).toBeVisible();
  await page.getByRole('button', { name: '체험 초기화' }).click();
  await expect(page).toHaveURL(/\/demo\/?$/);
  await page.goto('/demo/dashboard');
  await expect(page.getByRole('heading', { name: '금융 캘린더' })).toBeVisible();
  await page.goto('/demo/allocation');
  await expect(page.getByRole('heading', { name: '학생용 월급 분석 체험 준비 중' })).toBeVisible();
  await page.goto('/demo/signup');
  await expect(page).toHaveURL(/\/demo\/?$/);
  expect(requests).toEqual([]);
});

test('PC와 독립 브라우저 세션은 공개 체험을 유지한다', async ({ browser }) => {
  const first = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const second = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const a = await first.newPage();
    const b = await second.newPage();
    await Promise.all([a.goto('/demo'), b.goto('/demo')]);
    await expect(a.frameLocator('[data-payday-phone-frame]').getByLabel('학생용 체험 안내')).toBeVisible();
    await expect(b.getByLabel('학생용 체험 안내')).toBeVisible();
    const id = (page: typeof a) => page.evaluate(() => sessionStorage.getItem('payday-demo:identity'));
    expect(await id(a)).not.toBeNull();
    expect(await id(b)).not.toBeNull();
    expect(await id(a)).not.toBe(await id(b));
  } finally {
    await first.close();
    await second.close();
  }
});
