import { test, expect } from '@playwright/test';

test('세 담당자 화면을 실제 버튼으로 연결하고 실행 이력을 확인한다', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto('/preview/salary');
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  await expect(page.getByRole('textbox', { name: '아이디' })).toHaveValue('PAYDAY');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  await page.getByLabel('비밀번호', { exact: true }).press('Enter');
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await page
    .getByRole('region', { name: '최근 및 즐겨찾기' })
    .getByRole('link', { name: '우리WON 페이데이' })
    .click();
  const headerIcon = page.getByRole('link', { name: '은행 홈으로' }).locator('svg');
  const introIconPosition = await headerIcon.boundingBox();
  expect(introIconPosition).not.toBeNull();
  await page.getByRole('link', { name: '은행 홈으로' }).click();
  await expect(page.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await page.getByRole('region', { name: '최근 및 즐겨찾기' }).getByRole('link', { name: '우리WON 페이데이' }).click();
  await button('페이데이 만나보기').click();
  await button('3번째 소개 보기').click();
  await expect(page.getByRole('article', { name: '3 / 3' })).toBeInViewport({
    ratio: 0.95,
  });
  await button('약관 동의하기').click();
  await page
    .getByRole('checkbox', { name: /전체 동의/ })
    .check({ force: true });
  await button('연결하기').click();
  await button('전체 연결하기').click();
  await button('내 자산 보기').click();
  await button('급여와 정기지출 설정하기').click();
  await button('생활비로 보냈어요').click();
  await button('내 대시보드 보기').click();
  await expect(page.getByText('내일은 월급날이에요!')).toBeVisible();
  expect(await headerIcon.boundingBox()).toEqual(introIconPosition);
  await expect(
    page.getByRole('heading', { name: '금융 캘린더' }),
  ).toBeVisible();
  await button('월급 나누러 가기').click();
  await button('내 월급 나눠 보기').click();
  await button(/10만 원은 남겨/).click();
  await button('회의 시작하기').click();
  await button('발표 건너뛰기').click();
  await button('배분안 선택하기').click();
  await page.getByRole('dialog').getByRole('button', { name: /두지/ }).click();
  await button('이 계획으로 확정하기').click();
  await button('바로 실행하기').click();
  await page
    .locator('.plan-detail-row')
    .filter({ hasText: '투자계좌' })
    .getByRole('button', { name: '실행하기' })
    .click();
  await button('바로 실행하기').click();
  await expect(
    page.getByRole('heading', { name: '실행 완료했습니다.' }),
  ).toBeVisible();
  await button('대시보드 보기').click();
  await page.locator('.history-item summary').click();
  await expect(
    page.locator('.history-detail .row').filter({ hasText: '실제 실행 금액' }),
  ).toContainText('100,000원');
  await expect(page.locator('.todo-head')).toContainText('미실행 항목');
  await expect(
    page.locator('.todo-row').filter({ hasText: '투자계좌' }),
  ).toHaveCount(0);
});
