import { expect, test, type Page } from '@playwright/test';
import { expectBearer, stubLogin, stubUnauthenticatedSession } from './auth-fixtures';

async function openEntryFromHome(page: Page) {
  await page.evaluate(() => {
    history.pushState({}, '', '/payday/entry');
    dispatchEvent(new PopStateEvent('popstate'));
  });
}

test('접속 실패를 표시하고 재시도한 뒤 만료된 세션을 로그인으로 보낸다', async ({ page }) => {
  await stubUnauthenticatedSession(page);
  const loginURL = '**/api/v1/auth/login';
  const entryURL = '**/api/v1/entry';
  let attempts = 0;
  let finishLogin!: () => void;
  const waiting = new Promise<void>((resolve) => { finishLogin = resolve; });
  await page.route(loginURL, async (route) => {
    attempts += 1;
    await waiting;
    await route.abort('connectionrefused');
  });
  await page.goto('/payday/entry');
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  const password = page.getByLabel('비밀번호', { exact: true });

  const submit = page.locator('form.login-form button[type="submit"]');
  await submit.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  const loading = page.getByRole('status').filter({ hasText: '처리 중' });
  const progressBar = page.getByRole('progressbar', { name: '처리 중' });
  try {
    await expect(loading).toHaveCount(1);
    await expect(progressBar).toHaveCount(0);
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveText('로그인 중…');
    expect(attempts).toBe(1);
  } finally {
    finishLogin();
  }
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('서버와 연결하지 못했어요');
  await expect(password).toBeEditable();

  await page.unroute(loginURL);
  await stubLogin(page);
  await page.route(entryURL, (route) => route.fulfill({ status: 502 }));
  await password.press('Enter');
  await expect(page).toHaveURL('/');
  const bearer = expectBearer(page);
  await openEntryFromHome(page);
  await bearer;
  await expect(page.getByRole('alert')).toContainText('서버와 연결하지 못했어요');

  await page.unroute(entryURL);
  await page.route(entryURL, (route) => route.fulfill({
    status: 401,
    json: { success: false, data: null, error: { code: 'COMMON_401' } },
  }));
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page).toHaveURL(/\/login$/);
  const notice = page.getByRole('dialog');
  await expect(notice).toContainText('로그인이 만료되었거나 종료되었어요.');
  await notice.getByRole('button', { name: '확인' }).click();
  await expect(notice).not.toBeVisible();
  // 동일한 인증 종료 상태에서 이전 보호 화면으로 되돌아가도 안내를 재발급하지 않는다.
  await openEntryFromHome(page);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

for (const [next, destination] of [['SETTINGS', '/onboarding'], ['DASHBOARD', '/dashboard']] as const) {
  test(`진입 상태 ${next}의 기존 화면으로 이동한다`, async ({ page }) => {
    await stubLogin(page);
    await page.route('**/api/v1/entry', (route) => route.fulfill({
      json: { success: true, data: { next, completed: next === 'DASHBOARD' }, error: null },
    }));
    await page.goto('/payday/entry');
    await page.getByRole('textbox', { name: '아이디' }).fill('payday');
    await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
    await page.getByLabel('비밀번호', { exact: true }).press('Enter');
    await expect(page).toHaveURL('/');
    await openEntryFromHome(page);
    await expect(page).toHaveURL((url) => url.pathname === destination);
  });
}

for (const [next, destination] of [['SETTINGS', '/onboarding'], ['DASHBOARD', '/dashboard']] as const) {
  test(`기존 고객 ${next}는 메뉴에서 소개 없이 서비스로 진입한다`, async ({ page }) => {
    await stubLogin(page);
    await page.route('**/api/v1/entry', route => route.fulfill({ json: { success: true, data: { next, completed: next === 'DASHBOARD' }, error: null } }));
    await page.goto('/login');
    await page.getByRole('textbox', { name: '아이디' }).fill('PAYDAY');
    await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
    await page.getByLabel('비밀번호', { exact: true }).press('Enter');
    await expect(page).toHaveURL('/');
    await page.getByRole('link', { name: '전체 메뉴' }).click();
    await page.getByRole('region', { name: '최근 및 즐겨찾기' }).getByRole('link', { name: '우리WON 페이데이' }).click();
    await expect(page).toHaveURL((url) => url.pathname === destination);
    await expect(page.getByRole('button', { name: '페이데이 만나보기' })).toHaveCount(0);
  });
}
