import { expect, test, type Page } from '@playwright/test';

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
  await page.route('**/api/v1/auth/judge/prepare', route => route.fulfill({ json: { success: true, data: null, error: null } }));
  await page.route('**/api/v1/auth/judge/enter', route => {
    requests.push(route.request().postDataJSON());
    expect(route.request().headers().authorization).toBeUndefined();
    expect(route.request().headers()['x-payday-browser']).toBe('1');
    if (fail) return route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'TEMPORARILY_UNAVAILABLE' } } });
    session = 'judge';
    return route.fulfill({ json: { success: true, data: { accessToken: null, tokenType: 'Cookie', expiresIn: 3600, user }, error: null } });
  });
  await page.route('**/api/v1/home/accounts', route => route.fulfill({ json: { success: true, data: { accounts: [] }, error: null } }));
  await page.route('**/api/v1/auth/profile', route => route.fulfill({ json: { success: true, data: { userId: user.id, name: user.name }, error: null } }));
  return requests;
}

test('공통 QR 진입은 설치 안내 후 브라우저 체험으로 가입한다', async ({ page }) => {
  const requests = await fixture(page);
  await page.goto('/judge/');
  await expect(page.getByRole('button', { name: '브라우저에서 계속하기' })).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.getByRole('button', { name: '브라우저에서 계속하기' }).click();
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  expect(requests).toEqual([{}]);
  await page.reload();
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  expect(requests).toHaveLength(1);
});
test('실패 시 코드 입력 없이 명시적 재시도 안내', async ({ page }) => {
  const requests = await fixture(page, null, true);
  await page.goto('/judge/');
  await page.getByRole('button', { name: '브라우저에서 계속하기' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(requests).toHaveLength(1);
});
