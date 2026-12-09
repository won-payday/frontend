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
  await expect(page.getByRole('dialog')).not.toBeVisible();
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
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: '아이디' })).toBeVisible();
  await expect(page).toHaveURL('/login');
});


test('보호 API 인증 실패로 이동한 로그인 화면에서만 종료 팝업을 한 번 표시한다', async ({ page }) => {
  await page.route('**/api/v1/auth/session', route => route.fulfill({ json: { success: true, data: { userId: 'user_test' }, error: null } }));
  await page.route('**/api/v1/entry', route => route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } }));
  await page.goto('/');
  await expect(page.getByRole('link', { name: '전체 메뉴' })).toBeVisible();
  // 인증 복원 후 주소 직접 진입은 홈으로 이동하므로 SPA 내부 이동으로 보호 API를 호출한다.
  await page.evaluate(() => {
    history.pushState({}, '', '/payday/entry');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page).toHaveURL('/login');
  const notice = page.getByRole('dialog', { name: '로그인이 만료되었거나 종료되었어요. 다시 로그인해 주세요.' });
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: '확인' }).click();
  await expect(notice).not.toBeVisible();
  await expect(page.getByRole('textbox', { name: '아이디' })).toBeFocused();
  await page.getByRole('link', { name: '회원가입' }).click();
  await page.goBack();
  await expect(page).toHaveURL('/login');
  await expect(notice).not.toBeVisible();
});
