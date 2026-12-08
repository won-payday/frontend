import { expect, test, type Page } from '@playwright/test';
import { stubLogin } from './auth-fixtures';
import { toKstDate } from '../src/utils/format';

async function enter(page: Page, path: string) {
  await stubLogin(page);
  await page.goto('/login');
  await page.getByRole('textbox', { name: '아이디' }).fill('PAYDAY');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.evaluate((destination) => {
    history.pushState({}, '', destination);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('실패한 분석은 명시적으로 재시도하고 전체 취소 확인 전에는 세션을 보존한다', async ({
  page,
}) => {
  const run = {
    runId: 'r1',
    revision: 2,
    planVersion: 0,
    factPackVersion: null,
    isCurrent: true,
    state: 'FAILED',
    phase: 'ANALYZE',
    mode: 'INITIAL',
    issues: [{ code: 'AI_CALL_FAILED', message: '분석 실패', retryable: true }],
    speeches: [],
    opinions: [],
  };
  let deletes = 0;
  const keys: string[] = [];
  await page.route('**/api/v1/runs/r1', (route) => {
    if (route.request().method() === 'DELETE') deletes++;
    return route.fulfill({
      json: {
        success: true,
        data: route.request().method() === 'DELETE' ? { runId: 'r1', cancelled: true } : run,
        error: null,
      },
    });
  });
  await page.route('**/api/v1/runs/r1/start', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      revision: 2,
      planVersion: 0,
    });
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length === 1) return route.abort('connectionreset');
    return route.fulfill({ json: { success: true, data: run, error: null } });
  });
  await page.route('**/api/v1/dashboard', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          pending: [],
          hasPlan: false,
          currentSalaryId: null,
          asOf: null,
        },
      },
    }),
  );
  await page.route('**/api/v1/calendar?*', (route) =>
    route.fulfill({ json: { success: true, data: { entries: [], days: [] } } }),
  );
  await enter(page, '/allocation?runId=r1&salaryId=s1');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('분석 다시 시도').evaluate((e: HTMLButtonElement) => {
    e.click();
    e.click();
  });
  await button('같은 요청 다시 시도').click();
  await expect.poll(() => keys.length).toBe(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  await page.getByRole('link', { name: '은행 홈으로' }).click();
  await expect(page).toHaveURL('/');
  expect(deletes).toBe(0);
  await page.evaluate(() => {
    history.pushState({}, '', '/allocation?runId=r1&salaryId=s1');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await button('전체 분석 취소').click();
  expect(deletes).toBe(0);
  const confirmation = page.getByRole('dialog', { name: '분석을 취소할까요?' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: '분석 취소', exact: true }).click();
  await expect(page).toHaveURL('/dashboard');
  expect(deletes).toBe(1);
});

test('실행 응답 유실 시 같은 키로 재전송하고 결과 조회 실패는 GET만 재시도한다', async ({
  page,
}) => {
  const keys: string[] = [];
  let reads = 0;
  const plan = {
    planId: 'p1',
    salaryId: 's1',
    version: 1,
    approvalId: 'a1',
    status: 'APPROVED',
    principalKrw: 50000,
  };
  await page.route('**/api/v1/plans/p1', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          plan,
          latest: [
            {
              lineId: 'i1',
              category: 'SAVING',
              purpose: 'SAVING_DEPOSIT',
              amountKrw: 50000,
              executionTotalKrw: 50000,
              timing: 'NOW',
              executionDate: toKstDate(new Date()),
              conditions: [],
            },
          ],
          executions: [],
          approvalQuotes: [],
        },
      },
    }),
  );
  await page.route('**/api/v1/plans/p1/items/i1/execution-check', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      approvalId: 'a1',
      planVersion: 1,
      requestedKrw: 50000,
    });
    return route.fulfill({
      json: {
        success: true,
        data: {
          status: 'READY',
          checkRef: 'c1',
          lineId: 'i1',
          approvalId: 'a1',
          planVersion: 1,
          requestedKrw: 50000,
          remainingKrw: 50000,
          currentlyExecutableKrw: 50000,
          expiresAt: new Date(Date.now() + 300000).toISOString(),
          requiresReapproval: false,
          issues: [],
        },
      },
    });
  });
  await page.route('**/api/v1/plans/p1/items/i1/executions', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      approvalId: 'a1',
      planVersion: 1,
      requestedKrw: 50000,
      confirmed: true,
      checkRef: 'c1',
    });
    keys.push(route.request().headers()['idempotency-key']);
    return keys.length === 1
      ? route.abort('connectionreset')
      : route.fulfill({
          status: 202,
          json: {
            success: true,
            data: { executionId: 'e1', status: 'PENDING' },
          },
        });
  });
  await page.route('**/api/v1/executions/e1', (route) => {
    expect(route.request().method()).toBe('GET');
    return ++reads === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          json: {
            success: true,
            data: {
              executionId: 'e1',
              status: 'SUCCEEDED',
              executedKrw: 50000,
              remainingKrw: 0,
            },
          },
        });
  });
  await enter(page, '/execution?planId=p1');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('실행 전 확인').click();
  await button('확인한 금액으로 모의 실행').evaluate((e: HTMLButtonElement) => {
    e.click();
    e.click();
  });
  await button('같은 요청 다시 시도').click();
  await button('다시 시도').click();
  await expect(page.getByRole('status').filter({ hasText: '실행 완료' })).toBeVisible();
  expect(keys[0]).toBeTruthy();
  expect(keys).toEqual([keys[0], keys[0]]);
  expect(reads).toBe(2);
});
