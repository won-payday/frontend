import { expect, test } from '@playwright/test';
import { expectBearer, stubLogin } from './auth-fixtures';

test('로그인 후 홈, 전체 메뉴, 페이데이 동의 화면으로 이동한다', async ({ page }) => {
  await stubLogin(page);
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
  await page.getByRole('button', { name: '내 자산 보기' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  // 최초 설정: 내 자산 → 거래 용도 확인 → 급여와 정기지출 → 대시보드 (#43, Mock)
  await expect(page.getByRole('heading', { name: '자산 구성 한 눈에 보기' })).toBeVisible();
  await page.getByRole('button', { name: '급여와 정기지출 설정하기' }).click();
  await page.getByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' }).getByRole('button', { name: '생활비로 보냈어요' }).click();
  await expect(page).toHaveURL(/\/onboarding\/setup$/);
  await expect(page.getByText('정기 생활비', { exact: true })).toBeVisible();
  await expect(page.getByText('받는 분·거래처 · 이서진', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '내 대시보드 보기' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // 대시보드 첫 화면: 다음 월급날 D-day와 금융 캘린더 (#9, Mock)
  await expect(page.getByText('내일은 월급날이에요!')).toBeVisible();
  await expect(page.getByRole('heading', { name: '금융 캘린더' })).toBeVisible();
  await page.getByRole('button', { name: /11월 25일 수요일/ }).click();
  await expect(page.getByText('우리기획 월급')).toBeVisible();

  // 시연: 월급 알림 화면 담당에게 D-1 상태로 넘기므로, 잠시 기다려도 월급 입금 배너로 바뀌지 않는다
  await page.waitForTimeout(5000);
  await expect(page.getByText('내일은 월급날이에요!')).toBeVisible();
  await expect(page.getByRole('heading', { name: '이번 달도 수고했어요' })).toHaveCount(0);
});
