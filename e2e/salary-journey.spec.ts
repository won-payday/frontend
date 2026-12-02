import { test, expect } from '@playwright/test';

test('세 발표 후 의견이 선택사항이고 자동이체를 제외한 금액만 한 번 실행한다', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('아이디', { exact: true }).fill('payday');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
  await page.evaluate(() => {
    history.pushState({}, '', '/payday');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.getByRole('button', { name: '이번 월급 확인하기' }).click();
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 693 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.getByRole('button', { name: '내 월급 나눠 보기' }).click();
  await page.getByRole('button', { name: /10만 원은 남겨/ }).click();
  await expect(
    page.getByRole('button', { name: '배분안 선택하기' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '발표 건너뛰기' }).click();
  await page.getByRole('button', { name: '배분안 선택하기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /푸딩/ }).click();
  await page.getByRole('button', { name: '다른 안 선택하기' }).click();
  await page.getByRole('button', { name: '다음 배분안' }).click();
  await page.getByRole('button', { name: '두지', exact: true }).click();
  await expect(page.locator('.friend-opinion')).toContainText('투자에 보태면');
  await expect(page.locator('.friend-bubble')).toContainText('줄어요');
  await page.getByRole('button', { name: '배분안 선택하기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /두지/ }).click();
  await page.getByRole('button', { name: '계획 수정하기' }).click();
  await page.getByRole('button', { name: '수정한 계획 보기' }).click();
  await page.getByRole('button', { name: '이 계획으로 확정하기' }).click();
  await page.getByRole('button', { name: '확인하고 실행 화면 보기' }).click();
  const investment = page
    .locator('.plan-detail-row')
    .filter({ hasText: '투자계좌' });
  await expect(investment).toContainText('100,000원');
  await investment.getByRole('button', { name: '실행하기' }).click();
  await page.getByRole('button', { name: '모의 실행하기' }).click();
  await expect(
    page.getByRole('heading', { name: '모의 실행을 완료했어요' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '실행 목록으로' }).click();
  await expect(
    page
      .locator('.plan-detail-row')
      .filter({ hasText: '투자계좌' })
      .getByRole('button'),
  ).toHaveText('결과 보기');
});
