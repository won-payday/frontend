import { expect, test } from '@playwright/test';

test('로그인 후 홈, 전체 메뉴, 페이데이 동의 화면으로 이동한다', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  // 시작 화면(1.5초)은 시간에 따라 사라지므로 여기서는 로그인 화면만 기다린다. 표시 시간은 LoginPage 단위 테스트에서 확인한다.
  await expect(page.getByRole('heading', { name: '아이디 로그인' })).toBeVisible();

  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('아이디를 입력해 주세요.');
  await expect(page.getByRole('alertdialog').getByRole('button', { name: '확인' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByRole('textbox', { name: '아이디' })).toBeFocused();

  // 시연 계정과 다르면 다시 입력하게 한다.
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  await page.getByLabel('비밀번호', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('일치하지 않아요');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('비밀번호', { exact: true })).toHaveValue('');

  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();

  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page.getByRole('region', { name: '전체 메뉴' })).toBeVisible();

  await page.getByRole('region', { name: '최근 및 즐겨찾기' }).getByRole('link', { name: '우리WON 페이데이' }).click();
  await expect(page).toHaveURL(/\/payday\/intro$/);

  // 소개 → 소개 3장면 → 동의 화면 (#42)
  await page.getByRole('button', { name: '페이데이 만나보기' }).click();
  await expect(page).toHaveURL(/\/payday\/tour$/);
  // 장면 전환은 부드러운 스크롤이라, 마지막 장면 점을 눌러 이동한 뒤 버튼이 바뀔 때까지 기다린다.
  await page.getByRole('button', { name: '3번째 소개 보기' }).click();
  await page.getByRole('button', { name: '약관 동의하기' }).click();
  await expect(page.getByRole('heading', { name: /금융정보 활용에/ })).toBeVisible();

  await expect(page.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /수집·이용 동의/ }).check({ force: true });
  await expect(page.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /전체 동의/ }).check({ force: true });
  await page.getByRole('button', { name: '연결하기' }).click();

  // 세 기관 금융정보 연결 (#42, Mock 조회)
  await expect(page).toHaveURL(/\/payday\/connect$/);
  await expect(page.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();
  await page.getByRole('button', { name: '전체 연결하기' }).click();
  await expect(page.getByLabel('연결 완료')).toHaveCount(3);
  await page.getByRole('button', { name: '내 자산 보기' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
});
