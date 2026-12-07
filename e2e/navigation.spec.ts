import { expect, test } from '@playwright/test';
import { expectBearer, stubLogin } from './auth-fixtures';

test('로그인·기관 동의 후 추천 급여 정보를 수정하고 첫 대시보드에서 새 월급을 기다린다', async ({ page }) => {
  // UTC는 11월, 한국은 12월인 시점에서 실제 서비스의 캘린더 기준을 확인한다.
  await page.clock.setFixedTime(new Date('2026-11-30T15:05:00Z'));
  await stubLogin(page);
  await page.route('**/api/v1/dashboard', route => route.fulfill({json:{success:true,data:{hasPlan:false, currentSalaryId:null, pending:[], reservedKrw:null, remainingLivingKrw:null, spentKrw:null, asOf:'2026-11-25T09:00:00+09:00'}}}));
  await page.route('**/api/v1/calendar?*', route => route.fulfill({json:{success:true,data:{entries:[],days:[],month:'2026-12'}}}));
  await page.route('**/api/v1/entry', (route) => route.fulfill({
    json: { success: true, data: { next: 'CONNECT', completed: false }, error: null },
  }));
  const attempts: string[] = [];
  const cardKeys: string[] = [];
  await page.route('**/api/v1/consents', async (route) => {
    expect(route.request().headers().authorization).toBe('Bearer test-access-token');
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    const { institution, accepted } = route.request().postDataJSON();
    expect(accepted).toBe(true);
    attempts.push(institution);
    if (institution === 'CARD') {
      cardKeys.push(route.request().headers()['idempotency-key']);
      if (cardKeys.length === 1) {
        await route.fulfill({ status: 503 });
        return;
      }
    }
    const consentId = `consent-${institution}`;
    await route.fulfill({ json: { success: true, data: { consentId, institution, active: true }, error: null } });
  });
  await page.route('**/api/v1/syncs', async (route) => {
    expect(route.request().postDataJSON().consentIds).toEqual(['consent-BANK', 'consent-CARD', 'consent-SECURITIES']);
    await route.fulfill({ status: 202, json: { success: true, data: { syncId: 'sync-test', state: 'QUEUED', scopes: [] }, error: null } });
  });
  await page.route('**/api/v1/syncs/sync-test', (route) => route.fulfill({
    json: { success: true, data: {
      syncId: 'sync-test', state: 'COMPLETED',
      scopes: ['BANK:ACCOUNT', 'CARD:BILL', 'SECURITIES:ACCOUNT'].map(scope => ({ scope, status: 'SUCCESS', allPagesFetched: true, asOf: null, itemCount: null, warning: null })),
    }, error: null },
  }));
  const account = { accountRef: 'test-bank', label: '연동 급여계좌', institution: 'BANK', kind: 'BANK',
    isSalaryAccount: true, isLivingAccount: false, balanceKrw: 123456, riskGrade: 5 };
  await page.route('**/api/v1/assets', route => route.fulfill({ json: { success: true, data: {
    payrollRecommendation: { employer: '모의회사 P01', payday: 7, salaryAccountRef: account.accountRef, sampleCount: 3 },
    accounts: [account], holdings: [], groups: [], scopes: [], scoreDistribution: [],
    financialAssetsKrw: 123456, debtKrw: 0, netAssetsKrw: 123456, currentScore: null,
  } } }));
  await page.route('**/api/v1/expenses', route => route.fulfill({ json: { success: true,
    data: { schedules: [], institutionSchedules: [], needsClassification: [] } } }));
  await page.route('**/api/v1/settings/payroll', route => {
    const settings = route.request().postDataJSON();
    expect(settings).toMatchObject({ salaryAccountRef: account.accountRef, employer: '모의 급여 회사', payday: 25 });
    return route.fulfill({ json: { success: true, data: settings } });
  });
  await page.route('**/api/v1/onboarding/complete', route => route.fulfill({
    json: { success: true, data: { completed: true, next: 'DASHBOARD' } },
  }));
  await page.goto('/menu');
  await expect(page).toHaveURL(/\/login$/);
  // 시작 화면(1.5초)은 시간에 따라 사라지므로 여기서는 로그인 화면만 기다린다. 표시 시간은 LoginPage 단위 테스트에서 확인한다.
  await expect(page.getByRole('heading', { name: '아이디 로그인' })).toBeVisible();

  const userId = page.getByRole('textbox', { name: '아이디' });
  const password = page.getByLabel('비밀번호', { exact: true });
  await password.click();
  const missingId = page.getByRole('dialog', { name: '아이디를 입력해주세요.' });
  await expect(missingId).toBeVisible();
  await missingId.getByRole('button', { name: '확인' }).click();
  await expect(userId).toBeFocused();

  await userId.fill('페이데이pay-day1234');
  await expect(userId).toHaveValue('PAYDAY1234');
  await password.fill('Abcd!');
  await expect(page.getByLabel('비밀번호 글자 수')).toBeVisible();
  await page.getByRole('button', { name: '비밀번호 전체 삭제' }).click();
  await expect(password).toBeEmpty();
  await password.fill('wrong-password');
  await password.press('Enter');
  await expect(page.getByRole('alert')).toContainText('아이디 또는 비밀번호가 올바르지 않습니다.');
  await expect(password).toHaveValue('wrong-password');
  await expect(password).toBeFocused();

  await userId.fill('PAYDAY');
  await password.fill('1234abcd@');
  await password.press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('region', { name: '대표 계좌' })).toBeVisible();
  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByRole('region', { name: '전체 메뉴' })).toBeVisible();

  await page.getByRole('link', { name: '홈으로' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('region', { name: '대표 계좌' })).toBeVisible();

  await page.getByRole('link', { name: '전체 메뉴' }).click();
  await expect(page.getByRole('region', { name: '전체 메뉴' })).toBeVisible();

  await page.getByRole('region', { name: '최근 및 즐겨찾기' }).getByRole('link', { name: '우리WON 페이데이' }).click();
  await expect(page).toHaveURL(/\/payday\/intro$/);

  // 소개 → 소개 3장면 → 동의 화면 (#42)
  await page.getByRole('button', { name: '페이데이 만나보기' }).click();
  await expect(page).toHaveURL(/\/payday\/tour$/);
  // 장면 전환은 부드러운 스크롤이라, 마지막 장면 점을 눌러 이동한 뒤 버튼이 바뀔 때까지 기다린다.
  await page.getByRole('button', { name: '3번째 소개 보기' }).click();
  // 스크롤이 끝나기 전에 누르면 앞 장면으로 되돌아가는 경우가 있어, 3번째 장면이 화면에 다 들어온 뒤 누른다.
  await expect(page.getByRole('article', { name: '3 / 3' })).toBeInViewport({ ratio: 0.95 });
  await expect(page.getByRole('button', { name: '3번째 소개 보기' })).toHaveAttribute('aria-current', 'true');
  const bearer = expectBearer(page);
  await page.getByRole('button', { name: '약관 동의하기' }).click();
  await bearer;
  await expect(page.getByRole('heading', { name: /금융정보 활용에/ })).toBeVisible();

  await page.getByRole('link', { name: /내용 확인/ }).nth(2).click();
  await expect(page.getByRole('heading', { name: /우리카드/ })).toBeVisible();
  await expect(page.locator('.document-section').filter({ hasText: '정보를 제공받는 기관' })).toContainText('우리은행');
  await page.getByRole('link', { name: '확인' }).click();


  await expect(page.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /수집·이용 동의/ }).check({ force: true });
  await expect(page.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /전체 동의/ }).check({ force: true });
  expect(attempts).toEqual([]);
  const connect = page.getByRole('button', { name: '연결하기' });
  await connect.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole('alert')).toContainText('우리카드');
  expect(attempts).toEqual(['BANK', 'CARD', 'SECURITIES']);
  await page.getByRole('button', { name: '다시 시도' }).click();

  // 기관별 동의 응답을 받은 뒤 앞에서 확인하지 못한 기관만 다시 요청한다.
  await expect(page).toHaveURL(/\/payday\/connect$/);
  expect(attempts).toEqual(['BANK', 'CARD', 'SECURITIES', 'CARD']);
  expect(cardKeys[0]).toBe(cardKeys[1]);
  await expect(page.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();
  await page.getByRole('button', { name: '전체 연결하기' }).click();
  await expect(page.getByLabel('연결 완료')).toHaveCount(3);
  await page.getByRole('button', { name: '연결된 계좌 정보' }).first().click();
  const detail = page.locator('.connect-detail-panel').first();
  await expect(detail).toContainText(account.label);
  await expect(detail).toContainText('123,456원');
  await expect(detail).toContainText('위험등급 5등급');
  await page.getByRole('button', { name: '내 자산 보기' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  // 서버 추천을 먼저 표시하고, 고객이 수정한 값을 API-07로 저장한다.
  await expect(page.getByRole('heading', { name: '자산 구성 한 눈에 보기' })).toBeVisible();
  await page.getByRole('button', { name: '급여와 정기지출 설정하기' }).click();
  await expect(page).toHaveURL(/\/onboarding\/setup$/);
  await expect(page.getByText(account.label, { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: '수정', exact: true }).click();
  const payroll = page.getByRole('dialog', { name: '급여 정보 수정' });
  await expect(payroll.getByLabel('회사 이름')).toHaveValue('모의회사 P01');
  await expect(payroll.getByLabel('매월 급여일')).toHaveValue('7');
  await payroll.getByLabel('회사 이름').fill('모의 급여 회사');
  await payroll.getByLabel('매월 급여일').selectOption('25');
  await payroll.getByRole('button', { name: '저장하기' }).click();
  const calendarRequest = page.waitForRequest(request => new URL(request.url()).pathname === '/api/v1/calendar');
  await page.getByRole('button', { name: '내 대시보드 보기' }).click();
  expect(new URL((await calendarRequest).url()).searchParams.get('month')).toBe('2026-12');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('button', { name: /12월 1일.*오늘/ })).toBeVisible();
  await expect(page.getByText('다음 월급날까지')).toBeVisible();
  await expect(page.getByRole('button', { name: '월급 나누기' })).toHaveCount(0);
});
