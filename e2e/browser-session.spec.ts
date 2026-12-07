import { expect, test } from '@playwright/test';

test('Cookie 인증은 새로고침 후 복원되고 로그아웃 후 복원되지 않는다', async ({ page }) => {
  let authenticated = false;
  let sessionRequests = 0;
  await page.route('**/api/v1/auth/session', route => {
    sessionRequests += 1;
    return authenticated
      ? route.fulfill({ json: { success: true, data: { userId: 'user_test' }, error: null } })
      : route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } });
  });
  await page.route('**/api/v1/auth/login', route => {
    expect(route.request().headers()['x-payday-browser']).toBe('1');
    authenticated = true;
    return route.fulfill({ json: { success: true, data: { accessToken: null, tokenType: 'Cookie', expiresIn: 3600, user: { id: 'user_test', name: '테스트' } }, error: null } });
  });
  await page.route('**/api/v1/auth/logout', route => {
    expect(route.request().headers()['x-payday-browser']).toBe('1');
    authenticated = false;
    return route.fulfill({ json: { success: true, data: null, error: null } });
  });
  await page.goto('/login');
  await page.getByRole('textbox', { name: '아이디' }).fill('PAYDAY');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByLabel('비밀번호', { exact: true }).press('Enter');
  await expect(page).toHaveURL('/');
  const beforeReload = sessionRequests;
  await page.reload();
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  await expect(page).toHaveURL('/');
  expect(sessionRequests).toBeGreaterThan(beforeReload);
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL('/login');
  await page.reload();
  await expect(page.getByRole('textbox', { name: '아이디' })).toBeVisible();
  await expect(page).toHaveURL('/login');
});
