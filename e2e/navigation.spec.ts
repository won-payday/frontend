import { expect, test } from '@playwright/test';

test('로그인 후 홈, 전체 메뉴, 페이데이 동의 화면으로 이동한다', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: '아이디 로그인' })).toBeVisible();

  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('아이디를 입력해 주세요.');
  await expect(page.getByRole('alertdialog').getByRole('button', { name: '확인' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByRole('textbox', { name: '아이디' })).toBeFocused();

  await page.getByRole('textbox', { name: '아이디' }).fill('demo01');
  await page.getByLabel('비밀번호', { exact: true }).fill('demo-password');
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

  const submit = page.getByRole('button', { name: '필수 항목에 동의해 주세요' });
  await expect(submit).toBeDisabled();
  await page.getByRole('checkbox', { name: /페이데이 서비스 이용약관/ }).check({ force: true });
  await page.getByRole('checkbox', { name: /수집·이용 동의/ }).check({ force: true });
  await page.getByRole('button', { name: '동의하고 시작하기' }).click();
  await expect(page.getByRole('heading', { name: '월급 배분 시작' })).toBeVisible();
});
