import { expect, test } from '@playwright/test';
import { stubLogin } from './auth-fixtures';

// Vite의 /src/api/*.ts 모듈은 실제 Gateway 요청이 아니다.
// 공개 체험은 모듈을 정상 로드하되 실제 API 요청만 차단·검증한다.
function isGatewayApi(url: URL) {
  return url.pathname === '/api' || url.pathname.startsWith('/api/');
}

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
    const phone = page.locator('.desktop-presentation__phone');
    const screen = page.locator('.desktop-presentation__screen');
    await expect(phone).toHaveCSS('background-color', 'rgb(16, 36, 58)');
    await expect(screen).toHaveCSS('overflow', 'hidden');
    const phoneBounds = await phone.boundingBox();
    const screenBounds = await screen.boundingBox();
    const bezel = 8.8;
    expect(screenBounds!.x - phoneBounds!.x).toBeCloseTo(bezel, 0);
    expect(screenBounds!.y - phoneBounds!.y).toBeCloseTo(bezel, 0);
    expect(phoneBounds!.width - screenBounds!.width).toBeCloseTo(bezel * 2, 0);
    expect(phoneBounds!.height - screenBounds!.height).toBeCloseTo(bezel * 2, 0);
    expect(screenBounds!.width).toBeCloseTo(bounds!.width, 0);
    expect(screenBounds!.height).toBeCloseTo(bounds!.height, 0);
    const intro = page.getByRole('region', { name: '페이데이 서비스 소개' });
    await expect(intro).toBeVisible();
    await expect(intro.getByText('오늘은 페이데이!', { exact: true })).toBeVisible();
    await expect(intro.getByText('#월급배분', { exact: true })).toBeVisible();
    await expect(intro.locator('.desktop-presentation__trio img')).toHaveCount(3);
    await expect.poll(() => intro.locator('img').evaluateAll(nodes => nodes.every(node => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0))).toBe(true);
    const introBounds = await intro.boundingBox();
    expect(bounds!.x).toBeGreaterThan(introBounds!.x + introBounds!.width);
    expect(bounds!.x).toBeGreaterThan((1280 - 390 * scale) / 2);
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
    await expect(intro).toBeHidden();
    await expect.poll(async () => (await page.locator('iframe').boundingBox())?.height).toBeCloseTo(768, 0);
    expect((await page.locator('iframe').boundingBox())?.width).toBeCloseTo(390 * scale, 0);
    expect((await page.locator('iframe').boundingBox())?.x).toBeCloseTo((420 - 390 * scale) / 2, 0);
    expect(await frame.locator('html').evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([390, 844]);
    await expect(frame.getByRole('region', { name: '전체 메뉴' })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 1000 });
    await expect(intro).toBeVisible();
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

test('PC 배경은 좁거나 낮은 창에서 소개를 숨기고 동작 줄이기 설정을 존중한다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (isGatewayApi(url)) requests.push(url.pathname);
  });
  await page.route(isGatewayApi, route => route.abort());
  await page.goto('/demo/');
  const intro = page.getByRole('region', { name: '페이데이 서비스 소개' });
  const frame = page.frameLocator('[data-payday-phone-frame]');
  await expect(intro).toBeVisible();
  await expect(intro.locator('.desktop-presentation__trio img').first()).toHaveCSS('animation-name', 'none');
  await expect(frame.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 500 });
  await expect(intro).toBeHidden();
  await expect(frame.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(intro).toBeHidden();
  await expect(frame.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  expect(requests, '공개 체험의 실제 API 요청').toEqual([]);
});

test('모바일 직접 진입은 PC 배경과 iframe 없이 기존 앱을 표시한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (isGatewayApi(url)) requests.push(url.pathname);
  });
  await page.route(isGatewayApi, route => route.abort());
  await page.goto('/demo/');
  await expect(page.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  await expect(page.locator('.desktop-presentation')).toHaveCount(0);
  await expect(page.locator('[data-payday-phone-frame]')).toHaveCount(0);
  expect(requests, '공개 체험의 실제 API 요청').toEqual([]);
});

test('심사위원 PC 진입은 설치 안내 화면을 실제 휴대폰 프레임에 표시한다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const requests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (isGatewayApi(url)) requests.push(url.pathname);
  });
  await page.route(isGatewayApi, route => route.request().url().endsWith('/auth/session') ? route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } }) : route.abort());
  await page.goto('/judge/');
  await expect(page.getByRole('region', { name: '페이데이 서비스 소개' })).toBeVisible();
  const frame = page.frameLocator('[data-payday-phone-frame]');
  await expect(frame.getByRole('heading', { name: '심사위원 전용 접속' })).toBeVisible();
  await expect(frame.getByRole('button', { name: '브라우저에서 계속하기' })).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(path => path === '/api/v1/auth/session')).toBe(true);
});
