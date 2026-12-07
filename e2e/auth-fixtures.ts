import { expect, type Page } from '@playwright/test';

export const loginToken = 'test-access-token';

export async function stubUnauthenticatedSession(page: Page) {
  await page.route('**/api/v1/auth/session', route =>
    route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } }),
  );
}

export async function stubLogin(page: Page) {
  await stubUnauthenticatedSession(page);
  await page.route('**/api/v1/auth/login', async (route) => {
    const { loginId, password } = route.request().postDataJSON();
    if (loginId !== 'PAYDAY' || password !== '1234abcd@') {
      await route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'INVALID_CREDENTIALS' } } });
      return;
    }
    await route.fulfill({
      json: { success: true, data: { accessToken: loginToken, tokenType: 'Bearer', expiresIn: 3600, user: { id: 'user_test', name: '테스트' } }, error: null },
    });
  });
}

export async function expectBearer(page: Page) {
  const request = await page.waitForRequest('**/api/v1/entry');
  expect(request.headers().authorization).toBe(`Bearer ${loginToken}`);
}
