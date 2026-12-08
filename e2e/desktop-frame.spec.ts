import { expect, test } from '@playwright/test';
import { stubLogin } from './auth-fixtures';

for (const path of ['/login', '/preview/salary']) {
  test(`PC에서 ${path}의 휴대폰 틀과 로그인·스크롤을 확인한다`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    if (path === '/login') {
      await stubLogin(page);
      await page.route('**/api/v1/entry', route => route.fulfill({ json: { success: true, data: { next: 'CONNECT', completed: false }, error: null } }));
    }
    await page.goto(path);
    const frame = page.frameLocator('iframe[data-payday-phone-frame]');
    const bounds = await page.locator('iframe').boundingBox();
    const scale = 768 / 844;
    expect(bounds?.width).toBeCloseTo(390 * scale, 0);
    expect(bounds?.height).toBeCloseTo(768, 0);
    expect(bounds?.x).toBeCloseTo((1280 - 390 * scale) / 2, 0);
    expect(bounds?.y).toBeCloseTo(16, 0);
    expect(await frame.locator('html').evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([390, 844]);
    await frame.getByRole('textbox', { name: '아이디' }).fill('payday');
    await frame.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
    await frame.getByRole('button', { name: '로그인', exact: true }).click();
    await frame.getByRole('link', { name: '전체 메뉴' }).first().click();
    await frame.getByRole('region', { name: '전체 메뉴' }).waitFor();
    const root = frame.locator('html');
    await root.evaluate(el => el.scrollTo({ top: el.scrollHeight, behavior: 'instant' }));
    expect(await root.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await root.evaluate(el => el.scrollWidth)).toBe(390);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.setViewportSize({ width: 420, height: 800 });
    await expect.poll(async () => (await page.locator('iframe').boundingBox())?.height).toBeCloseTo(768, 0);
    expect((await page.locator('iframe').boundingBox())?.width).toBeCloseTo(390 * scale, 0);
    expect(await frame.locator('html').evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([390, 844]);
    await expect(frame.getByRole('region', { name: '전체 메뉴' })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 1000 });
    await expect.poll(async () => (await page.locator('iframe').boundingBox())?.height).toBeCloseTo(844, 0);
    expect(await frame.locator('html').evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([390, 844]);
    await expect(frame.getByRole('region', { name: '전체 메뉴' })).toBeVisible();
    if (path === '/login') {
      await expect(page).toHaveURL('/menu');
      await page.goBack();
      await expect(frame.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
      await page.goForward();
    } else {
      await expect(page).toHaveURL('/preview/salary');
    }
    await frame.getByRole('link', { name: '우리WON 페이데이', exact: true }).first().click();
    await frame.getByRole('button', { name: '페이데이 만나보기' }).click();
    const images = frame.locator('img');
    await expect.poll(() => images.count()).toBeGreaterThan(0);
    await expect.poll(() => images.evaluateAll(nodes => nodes.every(node => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0))).toBe(true);
  });
}
