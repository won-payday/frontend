import { test, expect } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true });

test('대시보드의 모의 급여 신호부터 승인·실행까지', async ({ page }) => {
  test.setTimeout(75000);
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/'))
      apiRequests.push(request.url());
  });
  await page.goto('/preview/salary?part=salary');
  await expect(page.getByText('내일은 월급날이에요!')).toBeVisible();
  await expect(
    page.getByRole('button', { name: '월급 나누러 가기' }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        document.querySelector('.salary-countdown')!.getBoundingClientRect()
          .top -
        document.querySelector('.payday-header')!.getBoundingClientRect()
          .bottom,
    ),
  ).toBe(12);
  await expect(page.locator('.payday-banner')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.abs(
          (document.querySelector('.payday-banner')?.getBoundingClientRect()
            .top ?? -1000) -
            document.querySelector('.payday-header')!.getBoundingClientRect()
              .bottom,
        ),
      ),
    )
    .toBeLessThan(0.1);
  await page
    .getByRole('heading', { name: '월급 배분 기록' })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole('heading', { name: '월급 배분 기록' }),
  ).toBeInViewport();
  await page.getByRole('button', { name: '배너 닫기' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const mini = document
          .querySelector('.payday-mini')
          ?.getBoundingClientRect();
        if (!mini) return Infinity;
        const top =
          mini.top -
          document.querySelector('.payday-header')!.getBoundingClientRect()
            .bottom;
        const bottom =
          document.querySelector('.cal-card')!.getBoundingClientRect().top -
          mini.bottom;
        return Math.abs(top - bottom);
      }),
    )
    .toBeLessThan(1);
  await page.getByRole('button', { name: '월급 나누기', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '이번 월급, 얼마를 나눠볼까요?' }),
  ).toBeVisible();
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 693 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  const amount = page.getByRole('textbox', { name: '나눌 금액' });
  await amount.tap();
  await expect(amount).toBeFocused();
  await expect(amount).toHaveAttribute('inputmode', 'numeric');
  await expect(page.locator('.salary-keys')).toBeHidden();
  await amount.fill('0');
  await expect(amount).toHaveValue('');
  await expect(amount).toHaveAttribute('placeholder', '금액을 입력하세요.');
  await expect(
    page.getByRole('button', { name: '내 월급 나눠 보기' }),
  ).toBeDisabled();
  await amount.fill('-200');
  await expect(amount).toHaveValue('200원');
  await amount.fill('3200000');
  await amount.press('Enter');
  await expect(amount).toHaveValue('3,200,000원');
  await page.getByRole('button', { name: '내 월급 나눠 보기' }).click();
  await expect(page.getByRole('dialog')).toHaveCSS(
    'animation-duration',
    '0.26s',
    { timeout: 16000 },
  );
  await page.getByRole('button', { name: /10만 원은 남겨/ }).click();
  const room = page.locator('.meeting-intro');
  await expect(room).toHaveCSS('transform', 'none');
  await expect(room).toHaveCSS('translate', 'none');
  await expect(room).toHaveCSS('border-top-width', '0px');
  await expect(room).toHaveCSS('border-radius', '0px');
  const header = page.locator('.payday-header');
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const headerBounds = await header.boundingBox();
  const frame = await page.locator('.payday-shell').boundingBox();
  const surface = page.locator('.payday-content');
  await expect(surface).toHaveCSS('background-image', /linear-gradient/);
  const bounds = await surface.boundingBox();
  expect(bounds!.y).toBeCloseTo(headerBounds!.y + headerBounds!.height, 0);
  expect(bounds!.width).toBe(frame!.width);
  expect(bounds!.y + bounds!.height).toBeCloseTo(frame!.y + frame!.height, 0);
  await page.getByRole('button', { name: '회의 시작하기' }).click();
  await expect(
    page.getByRole('button', { name: '배분안 선택하기' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '일시정지' }).click();
  const typed = page.locator('.friend-bubble .speech-rest');
  const remaining = await typed.textContent();
  await page.waitForTimeout(150);
  await expect(typed).toHaveText(remaining ?? '');
  await page.getByRole('button', { name: '이어서 보기' }).click();
  const before = (await page.locator('.friend-center h1').boundingBox())!;
  await page.getByRole('button', { name: '발표 건너뛰기' }).click();
  await expect(page.getByText(/할 말이 있어요!/)).toBeVisible();
  const after = (await page.locator('.friend-center h1').boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  await page.getByRole('button', { name: '다음 배분안' }).click();
  const heading = page.locator('.friend-center h1');
  const restingTop = (await heading.boundingBox())!.y;
  await page.getByRole('button', { name: '두지', exact: true }).click();
  await expect(
    page.getByRole('status', { name: '의견을 기다리는 중' }),
  ).toBeVisible();
  expect(Math.abs((await heading.boundingBox())!.y - restingTop)).toBeLessThan(
    1,
  );
  await expect(page.locator('.friend-opinion .speech-rest')).toHaveCount(0);
  await expect(page.locator('.friend-opinion')).toContainText('투자에 보태면');
  await expect(
    page.getByRole('status', { name: '답변을 기다리는 중' }),
  ).toBeVisible();
  await expect(page.locator('.friend-bubble')).toContainText('줄어요');
  await page.getByRole('button', { name: '배분안 선택하기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /푸딩/ }).click();
  await page.locator('.plan-stack button').first().hover();
  for (const segment of await page.locator('.plan-stack button').all()) {
    await segment.hover();
    const center = await segment.evaluate(
      (el) =>
        el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2,
    );
    const box = await page.getByRole('tooltip').boundingBox();
    expect(box).toBeTruthy();
    expect(center).toBeGreaterThanOrEqual(box!.x - 1);
    expect(center).toBeLessThanOrEqual(box!.x + box!.width + 1);
  }
  await expect(page.getByRole('tooltip')).toContainText('원');
  await expect(page.locator('.plan-split')).toHaveCSS('border-top-width', '0px');
  await page.getByRole('button', { name: '다른 안 보기' }).click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: /푸딩/ }),
  ).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: /두지/ }).click();
  await page.getByRole('button', { name: '계획 수정하기' }).click();
  const savings = page.getByLabel('적금', { exact: true });
  const initialSavings = await savings.inputValue();
  await savings.fill(String(Number(initialSavings) - 100));
  await expect(page.getByRole('status')).toHaveText('100원을 더 나눠 주세요.');
  await expect(
    page.getByRole('button', { name: '수정한 계획 보기' }),
  ).toBeDisabled();
  await savings.fill(initialSavings);
  await expect(page.getByRole('status')).toHaveText('월급 금액과 맞아요.');
  await page.getByRole('button', { name: '수정한 계획 보기' }).click();
  await page
    .getByRole('dialog', { name: '요청을 처리하고 있어요' })
    .getByRole('button', { name: '취소' })
    .click();
  await expect(
    page.getByRole('button', { name: '계획 수정하기' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '계획 수정하기' }).click();
  await page.getByRole('button', { name: '수정한 계획 보기' }).click();
  await page.getByRole('button', { name: '이 계획으로 확정하기' }).click();
  await expect(
    page.getByRole('heading', { name: '확정한 월급 계획' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('complementary', { name: '자동납입·정기이체 유의사항' }),
  ).toContainText('200,000원');
  await page.getByRole('button', { name: '바로 실행하기' }).click();
  const scheduleButton = page
    .locator('.exec-group')
    .filter({ has: page.getByRole('heading', { name: /실행 예정 항목/ }) })
    .locator('.plan-detail-row')
    .first()
    .getByRole('button');
  await expect(scheduleButton).toHaveText('일정 보기');
  await scheduleButton.click();
  await expect(scheduleButton).toHaveText('불러오는 중…');
  await expect(scheduleButton).toBeDisabled();
  await expect(page.locator('.txn-scheduled dd').first()).toHaveText(/원$/);
  await expect(page.locator('.txn-scheduled time')).toHaveText(
    /\d{4}년 \d{1,2}월 \d{1,2}일/,
  );
  await page.getByRole('button', { name: '실행 목록으로' }).click();
  const investment = page
    .locator('.plan-detail-row')
    .filter({ hasText: '투자계좌' });
  await expect(investment).toContainText('100,000원');
  await investment.getByRole('button', { name: '실행하기' }).click();
  await page.getByRole('button', { name: '바로 실행하기' }).click();
  await expect(
    page.getByRole('heading', { name: '실행 완료했습니다.' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '실행 목록으로' }).click();
  await expect(
    page
      .locator('.plan-detail-row')
      .filter({ hasText: '투자계좌' })
      .getByRole('button'),
  ).toHaveText('결과 보기');
  await page.getByRole('button', { name: '대시보드 보기' }).click();
  await expect(page.getByText(/두지의 안/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: '월급 나누러 가기' }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: '실행 목록 보기' }).click();
  await expect(
    page
      .locator('.plan-detail-row')
      .filter({ hasText: '투자계좌' })
      .getByRole('button'),
  ).toHaveText('결과 보기');
  await page.reload();
  await expect(page.getByText('내일은 월급날이에요!')).toBeVisible();
  await expect(
    page.getByRole('button', { name: '월급 나누러 가기' }),
  ).toBeVisible({ timeout: 8000 });
  expect(apiRequests).toEqual([]);
});
