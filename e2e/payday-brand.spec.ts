import { expect, test, type Locator } from '@playwright/test';

async function checkImage(image: Locator) {
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(node => node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0)).toBe(true);
}

test('모바일 320~430px에서 진입 카드와 소개·헤더·CTA를 확인한다', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route(url => url.pathname === '/api' || url.pathname.startsWith('/api/'), route => route.abort());
  for (const [width, height] of [[320, 568], [360, 640], [390, 693], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/demo/');
    const card = page.locator('.home-recommendation-card--stack').first();
    const row = card.locator('a.home-stack-row');
    const icon = row.locator('.home-stack-icon img');
    await expect(icon).toHaveAttribute('src', '/brand/symbol.svg');
    await row.scrollIntoViewIfNeeded();
    await checkImage(icon);
    const geometry = await card.locator('.home-stack-icon img').evaluateAll(nodes => nodes.map(node => {
      const image = node.getBoundingClientRect();
      const parent = node.parentElement!.getBoundingClientRect();
      return { width: image.width, height: image.height, dx: image.x + image.width / 2 - parent.x - parent.width / 2, dy: image.y + image.height / 2 - parent.y - parent.height / 2, fit: getComputedStyle(node).objectFit };
    }));
    expect(geometry).toHaveLength(3);
    for (const item of geometry) {
      expect(item.width).toBeCloseTo(geometry[0].width);
      expect(item.height).toBeCloseTo(geometry[0].height);
      expect(item.dx).toBeCloseTo(0);
      expect(item.dy).toBeCloseTo(0);
      expect(item.fit).toBe('contain');
    }
    expect(geometry[0].width).toBeCloseTo(geometry[0].height);
    await page.screenshot({ path: info.outputPath('brand-home-' + width + 'x' + height + '.png') });
    await row.click();
    await expect(page).toHaveURL(/\/demo\/payday\/intro$/);
    await page.evaluate(() => window.scrollTo(0, 0));
    const logo = page.locator('.brand-intro-logo');
    const header = page.locator('.app-header--payday .payday-brand-logo--symbol');
    const cta = page.getByRole('button', { name: '페이데이 만나보기' });
    await checkImage(logo.locator('img[src="/brand/symbol.svg"]'));
    await checkImage(logo.locator('img[src="/brand/wordmark-horizontal.svg"]'));
    await checkImage(header);
    await expect(logo).toBeInViewport({ ratio: 1 });
    await expect(cta).toBeInViewport({ ratio: 1 });
    const crew = page.locator('.brand-crew');
    await expect(crew).toBeVisible();
    await expect.poll(async () => {
      const [a, b, c] = await Promise.all([logo.boundingBox(), crew.boundingBox(), cta.boundingBox()]);
      return !!a && !!b && !!c && a.y + a.height <= b.y + 1 && b.y + b.height <= c.y + 1;
    }).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath('brand-intro-' + width + 'x' + height + '.png') });
    await page.goto('/demo/dashboard');
    await checkImage(page.locator('.payday-header .payday-brand-logo--symbol'));
    await expect(page.getByRole('link', { name: '은행 홈으로' })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath('brand-dashboard-' + width + 'x' + height + '.png') });
  }
});

test('PC 소개 및 운영 콘솔에서 브랜드 로고가 정해진 영역에 들어간다', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route(url => url.pathname === '/api' || url.pathname.startsWith('/api/'), route => route.abort());
  await page.goto('/demo/');
  const brand = page.locator('.desktop-presentation__payday-logo');
  await checkImage(brand.locator('img[src="/brand/symbol.svg"]'));
  await checkImage(brand.locator('img[src="/brand/wordmark-horizontal.svg"]'));
  await expect(brand).toHaveCSS('width', '178px');
  await expect(brand).toBeInViewport({ ratio: 1 });
  const [team, logo] = await Promise.all([page.locator('.desktop-presentation__team').boundingBox(), brand.boundingBox()]);
  expect(logo!.x + logo!.width).toBeLessThanOrEqual(team!.x + team!.width + 1);
  await page.screenshot({ path: info.outputPath('brand-desktop.png') });

  await page.goto('/preview/admin');
  const admin = page.locator('.ac-brand .ac-brand-symbol');
  await checkImage(admin);
  await expect(admin).toHaveCSS('width', '37px');
  await expect(admin).toHaveCSS('height', '37px');
  await expect(admin).toHaveCSS('object-fit', 'contain');
  await expect(admin).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('brand-admin.png') });
});

// main already contains the real judge entry (#296); this check does not create an account.
test('심사위원 실제 설치 안내의 신규 브랜드 및 기존 진입 동작을 확인한다', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  await page.route(url => url.pathname === '/api' || url.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    return path === '/api/v1/auth/session'
      ? route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } })
      : route.abort();
  });
  for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/judge/');
    const entry = page.locator('.judge-entry');
    await expect(entry.getByRole('heading', { name: '심사위원 전용 접속' })).toBeVisible();
    const logo = entry.getByRole('img', { name: '우리WON 페이데이' });
    await checkImage(logo.locator('img[src="/brand/symbol.svg"]'));
    await checkImage(logo.locator('img[src="/brand/wordmark-horizontal.svg"]'));
    await expect(logo).toBeInViewport({ ratio: 1 });
    await expect(entry.getByRole('button', { name: '브라우저에서 계속하기' })).toBeVisible();
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-judge.webmanifest');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath('brand-judge-' + width + 'x' + height + '.png') });
  }
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(path => path === '/api/v1/auth/session')).toBe(true);
});
