import { expect, test } from '@playwright/test';

test('로그인 후 홈, 전체 메뉴, 페이데이 동의 화면으로 이동한다', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  // 시작 화면(1.5초)은 시간에 따라 사라지므로 여기서는 로그인 화면만 기다린다. 표시 시간은 LoginPage 단위 테스트에서 확인한다.
  await expect(page.getByRole('heading', { name: '아이디 로그인' })).toBeVisible();

  const userId = page.getByRole('textbox', { name: '아이디' });
  const password = page.getByLabel('비밀번호', { exact: true });
  const loginButton = page.getByRole('button', { name: '로그인', exact: true });

  await expect(loginButton).toBeDisabled();
  await password.click();
  const missingId = page.getByRole('dialog', { name: '아이디를 입력해주세요.' });
  await expect(missingId).toBeVisible();
  await missingId.getByRole('button', { name: '확인' }).click();
  await expect(userId).toBeFocused();

  await userId.fill('pay-day');
  await expect(userId).toHaveValue('pay-day');
  await expect(loginButton).toBeDisabled();
  await userId.fill('PAYDAY');
  await password.fill('Abcd!');
  await expect(page.getByText('5자')).toBeVisible();
  await page.getByRole('button', { name: '비밀번호 전체 삭제' }).click();
  await expect(password).toBeEmpty();
  await password.fill('wrong-password');
  await password.press('Enter');
  await expect(page.getByRole('alert')).toContainText('아이디 또는 비밀번호가 올바르지 않습니다.');
  await expect(password).toHaveValue('wrong-password');
  await expect(password).toBeFocused();

  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();

  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page.getByRole('region', { name: '전체 메뉴' })).toBeVisible();

  await page.getByRole('region', { name: '최근 및 즐겨찾기' }).getByRole('link', { name: '우리WON 페이데이' }).click();
  await expect(page).toHaveURL(/\/payday\/intro$/);

  // 페이데이 소개 화면은 별도 담당이라, 세션을 유지한 채 동의 화면으로 클라이언트 라우팅한다.
  await page.evaluate(() => {
    window.history.pushState({}, '', '/payday/consent');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { name: /금융정보 활용에/ })).toBeVisible();

  await expect(page.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /수집·이용 동의/ }).check({ force: true });
  await expect(page.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /전체 동의/ }).check({ force: true });
  await page.getByRole('button', { name: '연결하기' }).click();
  await expect(page.getByRole('heading', { name: '월급 배분 시작' })).toBeVisible();
});
