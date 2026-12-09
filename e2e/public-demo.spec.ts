import { test, expect, type Page } from '@playwright/test';

// Vite 모듈(/src/api/*.ts)이 아니라 Gateway API 경로만 감시·차단한다.
function isApiUrl(url: URL) {
  return url.pathname === '/api' || url.pathname.startsWith('/api/');
}

async function observeDemo(page: Page) {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (isApiUrl(url)) requests.push(url.pathname);
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route(isApiUrl, route => route.abort());
  return () => {
    expect(requests, '공개 체험의 실제 API 요청').toEqual([]);
    expect(errors, '브라우저 실행 오류').toEqual([]);
  };
}

test('공개 체험은 로그인 없이 시작하고 직접 링크, 새로고침, 초기화에서 실제 API를 호출하지 않는다', async ({ page }) => {
  const verify = await observeDemo(page);
  await page.goto('/demo');
  await expect(page.getByRole('region', { name: '체험 안내' })).toHaveCount(0);
  await expect(page.getByText('학생용 MOCK 체험', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '체험 초기화' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
  const account = page.getByRole('region', { name: '대표 계좌' });
  await expect(account.getByText('우리 급여통장', { exact: true })).toBeVisible();
  await expect(account.getByText('우리 ****4821', { exact: true })).toBeVisible();
  await account.getByRole('button', { name: '잔액숨김' }).click();
  await expect(account.getByText('•••••••원', { exact: true })).toBeVisible();
  await account.getByRole('button', { name: '잔액보기' }).click();
  await expect(account.getByText('3,450,000원', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page).toHaveURL(/\/demo\/menu$/);
  await page.goBack();
  await expect(page.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/demo\/menu$/);
  await page.reload();
  const settings = page.getByRole('region', { name: '체험 안내' });
  await expect(settings).toBeVisible();
  await expect(settings).toContainText('시연용 가상 금융정보');
  await expect(settings).toContainText('미리 준비된 AI 응답');
  await expect(settings).toContainText('실제 금융거래는 발생하지 않아요');
  const before = await page.evaluate(() => {
    sessionStorage.setItem('payday-test-real-session-marker', 'unchanged');
    return sessionStorage.getItem('payday-demo:identity');
  });
  expect(before).not.toBeNull();
  await settings.getByRole('button', { name: '체험 초기화' }).click();
  const dialog = page.getByRole('dialog', { name: '처음부터 다시 체험할까요?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '취소', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/demo\/menu$/);
  expect(await page.evaluate(() => sessionStorage.getItem('payday-demo:identity'))).toBe(before);
  await settings.getByRole('button', { name: '체험 초기화' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('payday-demo:identity'))).toBe(before);
  await settings.getByRole('button', { name: '체험 초기화' }).click();
  await dialog.getByRole('button', { name: '초기화하기' }).click();
  await expect(page).toHaveURL(/\/demo\/?$/);
  await expect(page.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('payday-demo:identity'))).not.toBe(before);
  expect(await page.evaluate(() => sessionStorage.getItem('payday-test-real-session-marker'))).toBe('unchanged');
  await page.goto('/demo/dashboard');
  await expect(page.getByRole('heading', { name: '금융 캘린더' })).toBeVisible();
  await expect(page.getByRole('region', { name: '체험 안내' })).toHaveCount(0);
  await page.goto('/demo/allocation');
  await expect(page.getByRole('link', { name: '대시보드에서 월급 확인하기' })).toBeVisible();
  await page.goto('/demo/signup');
  await expect(page).toHaveURL(/\/demo\/?$/);
  await expect(page.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
  verify();
});

test('공개 체험은 소개부터 모의 실행·새로고침까지 실제 API 없이 이어진다', async ({ page }) => {
  test.setTimeout(90000);
  const verify = await observeDemo(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/demo');
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await page.getByRole('region', { name: '최근 및 즐겨찾기' }).getByRole('link', { name: '우리WON 페이데이' }).click();
  await button('페이데이 만나보기').click();
  await button('3번째 소개 보기').click();
  await expect(page.getByRole('article', { name: '3 / 3' })).toBeInViewport({ ratio: 0.95 });
  await button('약관 동의하기').click();
  await page.getByRole('checkbox', { name: /전체 동의/ }).check({ force: true });
  await button('연결하기').click();
  await button('전체 연결하기').click();
  await expect(button('내 자산 보기')).toBeEnabled();
  await page.locator('.connect-row--success').filter({hasText:'우리은행'}).getByRole('button',{name:'연결된 계좌 정보'}).click();
  await expect(page.locator('#connect-detail-BANK')).toContainText('3,450,000원');
  await expect(page.locator('#connect-detail-BANK')).toContainText('5,350,000원');
  await button('내 자산 보기').click();
  await expect(page.locator('.ob-donut [data-group]')).toHaveCount(4);
  await expect(page.locator('.ob-donut')).toHaveAttribute('aria-label', /-61,800,000원/);
  await button('급여와 정기지출 설정하기').click();
  const billSection = page.getByRole('region', { name: '매달 나가는 돈' });
  await expect(billSection.getByRole('note')).toContainText('1만 원 단위');
  await billSection.getByRole('button',{name:'＋ 정기지출 추가'}).click();
  const expenseSheet=page.getByRole('dialog',{name:'정기지출 추가'});
  await expenseSheet.getByRole('textbox',{name:'매월 나가는 금액'}).fill('150000');
  const categoryCards=expenseSheet.getByRole('group',{name:'정기지출 항목'});
  await expect(categoryCards.getByRole('button')).toHaveCount(9);
  await categoryCards.getByRole('button',{name:'도시가스',exact:true}).click();
  await expect(categoryCards.getByRole('button',{name:'도시가스',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(expenseSheet).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(expenseSheet.getByRole('button',{name:'선택 완료'})).toHaveCount(0);
  await expect(expenseSheet.getByRole('button',{name:/출금 계좌/})).toHaveCount(0);
  await categoryCards.getByRole('button',{name:'관리비',exact:true}).click();
  await expect(categoryCards.getByRole('button',{name:'관리비',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(categoryCards.getByRole('button',{name:'도시가스',exact:true})).toHaveAttribute('aria-pressed','false');
  await expect(expenseSheet.getByRole('textbox',{name:'매월 나가는 금액'})).toHaveValue('150,000');
  const dayInput=expenseSheet.getByRole('textbox',{name:'출금일'});
  await dayInput.fill('10');
  await expect(dayInput).toHaveAttribute('aria-invalid','true');
  await expect(expenseSheet.getByRole('button',{name:'저장하기'})).toBeDisabled();
  await dayInput.fill('15');
  await expect(dayInput).toHaveAttribute('aria-invalid','false');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expenseSheet.getByRole('button',{name:'저장하기'}).click();
  await expect(expenseSheet).not.toBeVisible();
  await expect(billSection.getByText('3건')).toBeVisible();
  await expect(billSection.getByRole('button',{name:/관리비/})).toContainText('150,000원');
  const salarySection = page.getByRole('region', { name: '급여 정보' });
  await expect(salarySection.getByText('조회 전용')).toBeVisible();
  await expect(salarySection.getByRole('button', { name: '수정', exact: true })).toHaveCount(0);
  await expect(salarySection.getByRole('switch', { name: '월급 입금 알림 받기' })).toBeEnabled();
  await button('내 대시보드 보기').click();
  await expect(page).toHaveURL(/\/demo\/dashboard$/);
  await expect(page.getByRole('heading', { name: '금융 캘린더' })).toBeVisible();
  await button('남은 돈 나누기').click();
  await expect(page.getByRole('heading', { name: '남은 돈, 얼마를 나눠볼까요?' })).toBeVisible();
  await expect(page.locator('#salary-input-range')).toContainText('2,200,000원');
  await expect(page.locator('#salary-input-range')).toContainText('3,000,000원');
  await expect(page.locator('#salary-input-range')).toContainText('3,100,000원');
  await expect(button('남은 돈 나눠 보기')).toBeEnabled();
  const amount = page.getByRole('textbox', {name:'나눌 금액'});
  await amount.click();
  for (let index = 0; index < 7; index += 1) {
    await page.keyboard.press('Backspace');
  }
  await expect(amount).toHaveValue('');
  await page.keyboard.type('2500000');
  await expect(amount).toHaveValue('2,500,000원');
  await expect(button('남은 돈 나눠 보기')).toBeDisabled();
  await page.getByRole('button',{name:'3,100,000원',exact:true}).click();
  await button('남은 돈 나눠 보기').click();
  await expect(button('건너뛰기')).toBeVisible();
  await button('건너뛰기').click();
  const duji = page.locator('section').filter({ has: page.getByRole('heading', { name: '두지의 배분안', exact: true }) }).filter({ has: button('이 배분안 선택') }).last();
  await expect(page.getByRole('heading', { name: '푸딩의 배분안' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '위비의 배분안' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '두지의 배분안' })).toBeVisible();
  await duji.getByRole('button', { name: '위비 의견 듣기' }).click();
  await expect(duji.getByRole('button', { name: '위비 의견 완료' })).toBeDisabled();
  await page.reload();
  await expect(duji.getByRole('button', { name: '위비 의견 완료' })).toBeDisabled();
  await duji.getByRole('button', { name: '이 배분안 선택' }).click();
  await button('원안 최종 적용').click();
  await expect(page.getByRole('heading', { name: '배분 계획 확인' })).toBeVisible();
  await button('이 계획 승인하기').click();
  await button('실행 전 확인').click();
  await expect(page.getByRole('heading', { name: '실행 전 확인 결과' })).toBeVisible();
  await button('확인한 금액으로 모의 실행').click();
  await expect(page.getByText('실행 완료', { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('실행 완료', { exact: true }).first()).toBeVisible();
  await page.goto('/demo/dashboard');
  await expect(page.getByRole('heading', { name: '금융 캘린더' })).toBeVisible();
  await page.goto('/demo');
  await expect(page.getByRole('region', { name: '대표 계좌' }).getByText('2,550,000원', { exact: true })).toBeVisible();
  verify();
});

test('PC와 독립 브라우저 세션은 공개 체험을 유지한다', async ({ browser }) => {
  const first = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const second = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const a = await first.newPage();
    const b = await second.newPage();
    const [verifyA, verifyB] = await Promise.all([observeDemo(a), observeDemo(b)]);
    await Promise.all([a.goto('/demo'), b.goto('/demo')]);
    const frame = a.frameLocator('[data-payday-phone-frame]');
    await expect(frame.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
    await expect(b.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
    await expect(frame.getByRole('region', { name: '체험 안내' })).toHaveCount(0);
    await expect(b.getByRole('region', { name: '체험 안내' })).toHaveCount(0);
    const id = (page: Page) => page.evaluate(() => sessionStorage.getItem('payday-demo:identity'));
    expect(await id(a)).not.toBeNull();
    expect(await id(b)).not.toBeNull();
    expect(await id(a)).not.toBe(await id(b));
    await frame.getByRole('link', { name: '전체 메뉴' }).click();
    await expect(a).toHaveURL(/\/demo\/menu$/);
    await expect(frame.getByRole('region', { name: '체험 안내' })).toBeVisible();
    await expect(b).toHaveURL(/\/demo\/?$/);
    const beforeA = await id(a);
    const beforeB = await id(b);
    await frame.getByRole('button', { name: '체험 초기화' }).click();
    await frame.getByRole('dialog', { name: '처음부터 다시 체험할까요?' }).getByRole('button', { name: '초기화하기' }).click();
    await expect(a).toHaveURL(/\/demo\/?$/);
    await expect(frame.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
    expect(await id(a)).not.toBe(beforeA);
    expect(await id(b)).toBe(beforeB);
    verifyA();
    verifyB();
  } finally {
    await first.close();
    await second.close();
  }
});

test('모드별 설치 시작 주소와 scope가 일치하고 일반 설치 주소를 유지한다', async ({ page }) => {
  const verify = await observeDemo(page);
  await page.goto('/demo');
  await expect(page).toHaveURL(/\/demo\/$/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-demo.webmanifest');
  await expect(page.getByRole('region', { name: '대표 계좌' }).getByText('3,450,000원', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '체험 안내' })).toHaveCount(0);
  verify();
  await page.route('**/api/v1/auth/session', route => route.fulfill({ status: 401, json: { success: false, data: null, error: { code: 'COMMON_401' } } }));
  await page.goto('/judge');
  await expect(page).toHaveURL(/\/judge\/$/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-judge.webmanifest');
  await expect(page.getByRole('heading', { name: '심사위원 전용 접속' })).toBeVisible();
  await expect(page.getByRole('button', { name: '브라우저에서 계속하기' })).toBeVisible();
});
