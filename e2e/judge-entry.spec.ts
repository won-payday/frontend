import { expect, test, type Page } from '@playwright/test';

const qr = 'A'.repeat(43);
const user = { id: 'user_judge', name: '심사위원' };
async function fixture(page: Page, initial: 'judge' | 'other' | null = null, fail = false) {
  let session = initial;
  const requests: unknown[] = [];
  await page.route('**/api/v1/auth/session', route => route.fulfill(session
    ? { json: { success: true, data: { userId: session === 'judge' ? user.id : 'user_other', demoInvite: session === 'judge' }, error: null } }
    : { status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } }));
  await page.route('**/api/v1/auth/logout', route => {
    session = null;
    return route.fulfill({ json: { success: true, data: null, error: null } });
  });
  await page.route('**/api/v1/auth/demo-invite/exchange', route => {
    requests.push(route.request().postDataJSON());
    expect(route.request().headers().authorization).toBeUndefined();
    expect(route.request().headers()['x-payday-browser']).toBe('1');
    if (fail) return route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'DEMO_INVITE_INVALID' } } });
    session = 'judge';
    return route.fulfill({ json: { success: true, data: { accessToken: null, tokenType: 'Cookie', expiresIn: 3600, user }, error: null } });
  });
  await page.route('**/api/v1/home/accounts', route => route.fulfill({ json: { success: true, data: { accounts: [] }, error: null } }));
  await page.route('**/api/v1/auth/profile', route => route.fulfill({ json: { success: true, data: { userId: user.id, name: user.name }, error: null } }));
  return requests;
}

test('QR 자동 교환 후 심사위원 scope 유지 및 새로고침 시 재교환 없음', async ({ page }) => {
  const requests = await fixture(page);
  await page.goto('/judge/#invite=' + qr);
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  await expect(page).toHaveURL(/\/judge\/$/);
  expect(requests).toEqual([{ kind: 'QR', credential: qr }]);
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page).toHaveURL(/\/judge\/menu$/);
  await page.reload();
  await expect(page.getByRole('region', { name: '최근 및 즐겨찾기' })).toBeVisible();
  expect(requests).toHaveLength(1);
});

test('기존 일반 로그인은 명시적으로 종료한 뒤 QR을 교환한다', async ({ page }) => {
  const requests = await fixture(page, 'other');
  await page.goto('/judge/#invite=' + qr);
  await expect(page.getByRole('button', { name: '기존 로그인 종료 후 계속' })).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.getByRole('button', { name: '기존 로그인 종료 후 계속' }).click();
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  expect(requests).toHaveLength(1);
});

test('PC 코드는 정규화하여 한 번 교환하고 일반 로그인을 요구하지 않는다', async ({ page }) => {
  const requests = await fixture(page);
  await page.goto('/judge/');
  await page.getByLabel('접속 코드').fill('abcd-efgh jkmn');
  await page.getByRole('button', { name: '접속하기' }).click();
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  expect(requests).toEqual([{ kind: 'PC_CODE', credential: 'ABCDEFGHJKMN' }]);
});

test('만료·사용된 QR은 자동 재교환하지 않는다', async ({ page }) => {
  const requests = await fixture(page, null, true);
  await page.goto('/judge/#invite=' + qr);
  await expect(page.getByRole('alert')).toContainText('이미 사용');
  await expect(page).toHaveURL(/\/judge\/$/);
  expect(requests).toHaveLength(1);
  await page.reload();
  await expect(page.getByLabel('접속 코드')).toBeVisible();
  expect(requests).toHaveLength(1);
});
