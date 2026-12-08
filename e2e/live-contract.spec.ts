import { expect, test, type Page } from '@playwright/test';
import { stubLogin } from './auth-fixtures';
// backend 381ff48, docs/api/examples. These fixtures only run inside Playwright.
import flow from './fixtures/contract-success.json' with { type: 'json' };
import question from './fixtures/question.json' with { type: 'json' };

const run = '/api/v1/runs/' + flow.run.data.runId;
const plan = '/api/v1/plans/' + flow.apply.response.data.planId;
const allocation =
  '/allocation?' +
  new URLSearchParams({
    runId: flow.run.data.runId,
    salaryId: flow.salary.data.salaryId,
  });

async function login(page: Page) {
  await page.getByRole('textbox', { name: '아이디' }).fill('payday');
  await page.getByLabel('비밀번호', { exact: true }).fill('1234abcd@');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
}

async function enterAllocation(page: Page) {
  await page.goto('/login');
  await login(page);
  await expect(page).toHaveURL('/');
  await page.evaluate(destination => {
    history.pushState({}, '', destination);
    dispatchEvent(new PopStateEvent('popstate'));
  }, allocation);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.abort());
  await stubLogin(page);
});

for (const global of [true, false]) {
  for (const type of ['OPTION', 'DIRECT_AMOUNT', 'SKIP'] as const) {
    test('질문 응답 키와 값 ' + (global ? '공통 ' : '개인 ') + type, async ({ page }) => {
      const initial = structuredClone(question);
      initial.data.currentQuestion.allowDirectAmount = true;
      initial.data.currentQuestion.requiresGlobalConfirmation = global;
      if (!global) {
        initial.data.currentQuestion.askedBy = 'DOOJI';
        initial.data.currentQuestion.scope = 'LOCAL_PREFERENCE';
      }
      let answered = false;
      await page.route('**' + run, (route) =>
        route.fulfill({ json: answered ? flow.meeting : initial }),
      );
      await page.route('**' + run + '/candidates', (route) =>
        route.fulfill({ json: flow.candidates }),
      );
      await page.route('**' + run + '/questions/*/answers', (route) => {
        expect(route.request().postDataJSON()).toEqual({
          revision: 1,
          factPackVersion: null,
          globalApplicationConfirmed: type !== 'SKIP' && global,
          answerType: type,
          ...(type === 'OPTION' ? { optionId: 'cash-choice-a' } : {}),
          ...(type === 'DIRECT_AMOUNT' ? { amountKrw: 200 } : {}),
        });
        answered = true;
        return route.fulfill({ json: flow.meeting });
      });
      await enterAllocation(page);
      await expect(page.getByRole('dialog', { name: initial.data.currentQuestion.text })).toBeVisible();
      await expect(page.getByRole('checkbox', { name: '모든 배분안에 적용' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: '추가 현금 200,000원 확보' })).toBeEnabled();
      if (type === 'DIRECT_AMOUNT')
        await page.getByRole('spinbutton').fill('200');
      await page
        .getByRole('button', {
          name: {
            SKIP: '건너뛰기',
            OPTION: '추가 현금 200,000원 확보',
            DIRECT_AMOUNT: '답변하기',
          }[type],
        })
        .click();
      await page.getByRole('button', { name: '위비 효율', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: '위비의 배분안' }),
      ).toBeVisible();
    });
  }
}

test('전체 분석 취소는 팝업에서 한 번만 확인하고 요청한다', async ({ page }) => {
  let cancellations = 0;
  await page.route('**' + run, route => {
    if (route.request().method() === 'DELETE') {
      cancellations++;
      return route.fulfill({ json: { success: true, data: { runId: flow.run.data.runId, cancelled: true }, error: null } });
    }
    return route.fulfill({ json: question });
  });
  await enterAllocation(page);
  const open = page.getByRole('dialog', { name: question.data.currentQuestion.text }).getByRole('button', { name: '전체 분석 취소', exact: true });
  await open.click();
  const dialog = page.getByRole('dialog', { name: '분석을 취소할까요?' });
  await expect(dialog).toBeVisible();
  expect(cancellations).toBe(0);
  await dialog.getByRole('button', { name: '계속 분석하기' }).click();
  await expect(dialog).not.toBeVisible();
  expect(cancellations).toBe(0);
  await expect(open).toBeFocused();
  await open.click();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  expect(cancellations).toBe(0);
  await open.click();
  await dialog.getByRole('button', { name: '분석 취소', exact: true }).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page).toHaveURL('/dashboard');
  expect(cancellations).toBe(1);
});

test('필수 배정 부족 시 질문 대신 금액 재입력을 제공한다', async ({ page }) => {
  let cancelled = 0;
  await page.route('**' + run, route => {
    if (route.request().method() === 'DELETE') {
      cancelled++;
      return route.fulfill({ json: { success: true, data: { runId: flow.run.data.runId, cancelled: true }, error: null } });
    }
    return route.fulfill({ json: { ...question, data: { ...question.data, state: 'BLOCKED', currentQuestion: null, issues: [{ code: 'INSUFFICIENT_FUNDS', message: '필수 배정액이 선택한 월급 원금보다 큽니다.', retryable: false, shortfallKrw: 1850000 }] } } });
  });
  await page.route('**/api/v1/salaries/*', route => route.fulfill({ json: flow.salary }));
  await enterAllocation(page);
  await expect(page.getByText('1,850,000원')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '금액 다시 입력하기' }).click();
  await expect(page).toHaveURL(/\/payday\?salaryId=/);
  expect(cancelled).toBe(1);
});

for (const execution of [
  'accepted',
  'conflict-with-id',
  'conflict-without-id',
] as const) {
  test(
    '후보 선택·수정 복구·적용·재승인·실행 결과 ' + execution,
    async ({ page }) => {
      let edited = false;
      let approvals = 0;
      let approved = false;
      let executions = 0;
      let selections = 0;
      const keys: string[] = [];
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route('**' + run, (route) =>
        route.fulfill({ json: edited ? flow.edit.result : flow.meeting }),
      );
      await page.route('**' + run + '/candidates', (route) =>
        route.fulfill({ json: flow.candidates }),
      );
      await page.route('**' + run + '/selection', async (route) => {
        expect(route.request().postDataJSON()).toEqual(flow.selection.request);
        selections++;
        await gate;
        await route.fulfill({ json: flow.selection.response });
      });
      await page.route('**' + run + '/revisions', (route) => {
        expect(route.request().postDataJSON()).toEqual(flow.edit.request);
        edited = true;
        return route.fulfill({ status: 202, json: flow.edit.response });
      });
      await page.route('**' + run + '/apply', (route) => {
        expect(route.request().postDataJSON()).toEqual(flow.apply.request);
        return route.fulfill({ json: flow.apply.response });
      });
      await page.route('**' + plan, (route) =>
        route.fulfill({
          json: {
            success: true,
            data: {
              plan: {
                ...flow.apply.response.data,
                ...(approved
                  ? {
                      status: 'APPROVED',
                      approvalId: flow.approval.response.data.approvalId,
                    }
                  : {}),
              },
              latest: flow.approval.response.data.items.map(item => ({ ...item, executionDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) })),
              executions:
                executions && execution === 'conflict-without-id'
                  ? [flow.execute.response.data]
                  : [],
              approvalQuotes:
                approvals === 1
                  ? [
                      {
                        lineId: 'contract-quote-line',
                        quote: {
                          quoteRef: 'refreshed-quote',
                          principalKrw: 1000,
                          totalDebitKrw: 1010,
                          feeKrw: 10,
                          validUntil: '2026-12-01T09:10:00+09:00',
                        },
                      },
                    ]
                  : [],
            },
          },
        }),
      );
      await page.route('**' + plan + '/approvals', (route) => {
        expect(route.request().postDataJSON()).toEqual({
          ...flow.approval.request,
          confirmedQuotes:
            approvals === 1
              ? [{ lineId: 'contract-quote-line', quoteRef: 'refreshed-quote' }]
              : [],
        });
        keys.push(route.request().headers()['idempotency-key']);
        if (++approvals === 1)
          return route.fulfill({
            status: 409,
            json: {
              success: false,
              error: { code: 'QUOTE_CHANGED', message: '견적 변경' },
            },
          });
        approved = true;
        return route.fulfill({ status: 201, json: flow.approval.response });
      });
      await page.route('**/execution-check', (route) => {
        expect(route.request().postDataJSON()).toEqual(flow.check.request);
        // The fixture is historical; the server issues a fresh, short-lived check.
        const response = structuredClone(flow.check.response);
        response.data.checkedAt = new Date().toISOString();
        response.data.expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
        return route.fulfill({ json: response });
      });
      await page.route('**/items/*/executions', (route) => {
        executions++;
        expect(route.request().postDataJSON()).toEqual(flow.execute.request);
        if (execution === 'accepted')
          return route.fulfill({ status: 202, json: flow.execute.response });
        return route.fulfill({
          status: 409,
          json: {
            success: false,
            error: {
              code: 'EXECUTION_IN_PROGRESS',
              message: '기존 실행 조회',
              ...(execution === 'conflict-with-id'
                ? { executionId: flow.receipt.data.executionId }
                : {}),
            },
          },
        });
      });
      let reads = 0;
      await page.route(
        '**/executions/' + flow.receipt.data.executionId,
        (route) => {
          if (++reads === 1) return route.abort();
          return route.fulfill({ json: flow.receipt });
        },
      );
      await enterAllocation(page);
      await page.getByRole('button', { name: '위비 효율', exact: true }).click();
      const choose = page
        .locator('section.pd-card')
        .filter({ has: page.getByRole('heading', { name: '위비의 배분안' }) })
        .getByText('이 배분안 선택');
      await choose.evaluate((b: HTMLButtonElement) => {
        b.click();
        b.click();
      });
      try {
        await expect(
          page.getByRole('progressbar', { name: '처리 중' }),
        ).toBeVisible();
        await expect(choose).toBeDisabled();
        expect(selections).toBe(1);
      } finally {
        release();
      }
      const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
      await button('금액·실행일 수정').click();
      await button('수정안 비교 요청').click();
      await expect(button('수정안 최종 적용')).toBeVisible();
      await page.route('**/api/v1/auth/session', route => route.fulfill({ json: { success: true, data: { userId: 'user_test' }, error: null } }));
      const resumeUrl = new URL(page.url());
      await page.reload();
      await expect(page).toHaveURL('/');
      // 새 문서 진입은 홈으로 보내되, 앱 내부 이동으로 기존 분석 복구를 검증한다.
      await page.evaluate(path => {
        history.pushState({}, '', path);
        dispatchEvent(new PopStateEvent('popstate'));
      }, resumeUrl.pathname + resumeUrl.search);
      await button('수정안 최종 적용').click();
      await expect(page.locator('.execution-product-summary').filter({ has: page.getByText('선택한 배분 원금', { exact: true }) }).getByText('100,000원', { exact: true })).toBeVisible();
      await expect(page.locator('.live-money-row').filter({ has: page.getByText('미배분 급여', { exact: true }) }).getByText('0원', { exact: true })).toBeVisible();
      await expect(page.locator('.execution-line-heading').getByLabel('계획 배분액 100,000원', { exact: true })).toBeVisible();
      await expect(page.locator('.live-money-row').filter({ has: page.getByText('계획 총출금액', { exact: true }) }).getByText('100,000원', { exact: true })).toBeVisible();
      await button('이 계획 승인하기').click();
      await expect(page.getByText(/견적이 바뀌었어요/)).toBeVisible();
      const feeRow = page.getByRole('region', { name: '상환 견적' }).locator('dl > div').filter({ has: page.getByText('수수료', { exact: true }) });
      await expect(feeRow.getByText('수수료', { exact: true })).toBeVisible();
      await expect(feeRow.getByText('10원', { exact: true })).toBeVisible();
      await button('이 계획 승인하기').click();
      await expect.poll(() => keys.length).toBe(2);
      expect(keys[0]).toBeTruthy();
      expect(keys[1]).toBeTruthy();
      expect(keys[1]).not.toBe(keys[0]);
      await button('실행 전 확인').click();
      await expect(page.getByRole('heading', { name: '실행 전 확인 결과' })).toBeFocused();
      await button('확인한 금액으로 모의 실행').evaluate(
        (b: HTMLButtonElement) => {
          b.click();
          b.click();
        },
      );
      await button('다시 시도').click();
      const resultHeading = page.getByRole('heading', { name: '실행 결과', exact: true });
      await expect(resultHeading).toBeFocused();
      const resultStatus = page.getByRole('region', { name: '실행 결과', exact: true }).getByRole('status');
      await expect(resultStatus).toContainText('실행 완료');
      await expect(resultStatus).toContainText('100,000원');
      await expect(resultStatus).toContainText('0원');
      await expect(page.getByRole('region', { name: '실행 결과', exact: true }).locator('.live-money-row').filter({ has: page.getByText('실제 실행액', { exact: true }) }).getByText('100,000원', { exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: '실행 결과', exact: true }).locator('.live-money-row').filter({ has: page.getByText('현재 미실행 잔여액', { exact: true }) }).getByText('0원', { exact: true })).toBeVisible();
      expect(executions).toBe(1);
      expect(reads).toBe(2);
    },
  );
}

test('분석 중 상단 뒤로가기는 취소 확인 후 원금 입력으로 이동한다', async ({ page }) => {
  let cancelled = 0;
  await page.route('**' + run, route => {
    if (route.request().method() === 'DELETE') {
      cancelled++;
      return route.fulfill({ json: { success: true, data: { runId: flow.run.data.runId, cancelled: true }, error: null } });
    }
    return route.fulfill({ json: { ...question, data: { ...question.data, state: 'RUNNING', currentQuestion: null } } });
  });
  await page.route('**/api/v1/salaries/*', route => route.fulfill({ json: flow.salary }));
  await enterAllocation(page);
  await expect(page.getByRole('heading', { name: '내 금융정보를 살펴보고 있어요' })).toBeVisible();
  await page.getByRole('link', { name: '뒤로가기' }).click();
  const confirmation = page.getByRole('dialog', { name: '분석을 취소할까요?' });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByRole('button', { name: '계속 분석하기' })).toBeFocused();
  await confirmation.getByRole('button', { name: '계속 분석하기' }).click();
  expect(cancelled).toBe(0);
  await page.getByRole('link', { name: '뒤로가기' }).click();
  await confirmation.getByRole('button', { name: '분석 취소', exact: true }).click();
  await expect(page).toHaveURL(/\/payday\?salaryId=/);
  expect(cancelled).toBe(1);
});


test('분석 폴링 오류 화면에서 상단 뒤로가기를 막지 않는다', async ({ page }) => {
  let failed = false;
  let cancelled = 0;
  await page.route('**' + run, route => {
    if (route.request().method() === 'DELETE') {
      cancelled++;
      return route.fulfill({ json: { success: true, data: { runId: flow.run.data.runId, cancelled: true }, error: null } });
    }
    if (failed) return route.fulfill({ status: 404, json: { success: false, data: null, error: { code: 'RUN_NOT_AVAILABLE', message: '분석 정보를 확인할 수 없어요.' } } });
    return route.fulfill({ json: flow.run });
  });
  await page.route('**/api/v1/salaries/*', route => route.fulfill({ json: flow.salary }));
  await enterAllocation(page);
  await expect(page.getByRole('heading', { name: '내 금융정보를 살펴보고 있어요' })).toBeVisible();
  failed = true;
  await expect(page.getByRole('link', { name: '대시보드에서 월급 확인하기' })).toBeVisible({ timeout: 20000 });
  await page.getByRole('link', { name: '뒤로가기' }).click();
  await expect(page).toHaveURL(/\/payday\?/);
  expect(cancelled).toBe(0);
});

test('뒤로가기 확인 중 완료된 분석은 취소하지 않고 원금 화면으로 이동한다', async ({ page }) => {
  let completed = false;
  let cancelled = 0;
  await page.route('**' + run, route => {
    if (route.request().method() === 'DELETE') {
      cancelled++;
      return route.fulfill({ json: { success: true, data: { runId: flow.run.data.runId, cancelled: true }, error: null } });
    }
    return route.fulfill({ json: completed ? { ...flow.meeting, data: { ...flow.meeting.data, state: 'READY', phase: 'COMPLETE' } } : flow.run });
  });
  await page.route('**' + run + '/candidates', route => route.fulfill({ json: flow.candidates }));
  await page.route('**/api/v1/salaries/*', route => route.fulfill({ json: flow.salary }));
  await enterAllocation(page);
  await expect(page.getByRole('heading', { name: '내 금융정보를 살펴보고 있어요' })).toBeVisible();
  await page.getByRole('link', { name: '뒤로가기' }).click();
  const confirmation = page.getByRole('dialog', { name: '분석을 취소할까요?' });
  await expect(confirmation).toBeVisible();
  completed = true;
  await expect(page.getByRole('heading', { name: '어떤 배분안이 좋을까요?', includeHidden: true })).toBeAttached({ timeout: 20000 });
  await confirmation.getByRole('button', { name: '분석 취소', exact: true }).click();
  await expect(page).toHaveURL(/\/payday\?salaryId=/);
  expect(cancelled).toBe(0);
});

for (const [width, height] of [[320, 568], [360, 640], [390, 693], [390, 844], [430, 932]]) {
  test.describe('배분 비교 모바일 ' + width + '×' + height, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('세 금액 열과 터치 그래프, 수정 화면을 검수한다', async ({ page }, testInfo) => {
      const candidates = structuredClone(flow.candidates);
      const pudding = candidates.data.candidates.find(c => c.role === 'PUDDING')!;
      const dooji = candidates.data.candidates.find(c => c.role === 'DOOJI')!;
      // Synthetic UI-only edge cases. Keep WIBEE unchanged for selection/edit.
      pudding.lines.push({ ...pudding.lines[0], lineId: 'matrix-zero', category: 'LIVING', amountKrw: 0 });
      dooji.lines.push({ ...dooji.lines[0], lineId: 'matrix-invalid', category: 'LIVING', amountKrw: -1 });
      await page.route('**' + run, route => route.fulfill({ json: flow.meeting }));
      await page.route('**' + run + '/candidates', route => route.fulfill({ json: candidates }));
      await page.route('**' + run + '/selection', route => route.fulfill({ json: flow.selection.response }));
      await enterAllocation(page);
      const matrix = page.getByRole('region', { name: '항목별 배분 금액 비교' });
      await expect(matrix).toBeVisible();
      expect(await matrix.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await expect(matrix.getByRole('group', { name: '생활비 · 푸딩 · 0원', exact: true })).toHaveText('0');
      await expect(matrix.getByRole('group', { name: '생활비 · 위비 · 해당 항목 없음', exact: true })).toHaveText('—');
      await expect(matrix.getByRole('group', { name: '생활비 · 두지 · 확인 필요', exact: true })).toHaveText('확인 필요');
      const columns = matrix.locator('.candidate-full-column');
      const categoryCount = new Set(candidates.data.candidates.flatMap(candidate => candidate.lines.map(line => line.category))).size;
      await expect(columns).toHaveCount(candidates.data.candidates.length);
      const cells = matrix.locator('.candidate-full-column > .candidate-amount-cell');
      expect(await cells.count()).toBeGreaterThan(0);
      await expect(cells).toHaveCount(categoryCount * candidates.data.candidates.length);
      for (const column of await columns.all()) {
        await expect(column.locator('.candidate-amount-cell')).toHaveCount(categoryCount);
      }
      for (const cell of await cells.all()) {
        const rect = await cell.boundingBox();
        expect(rect).not.toBeNull();
        expect(rect!.x).toBeGreaterThanOrEqual(0);
        expect(rect!.x + rect!.width).toBeLessThanOrEqual(width + 1);
        expect(await cell.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      const capture = async (name: string) => {
        await testInfo.attach(name + '-' + width + 'x' + height, {
          body: await page.screenshot({ fullPage: true, animations: 'disabled' }),
          contentType: 'image/png',
        });
      };
      await capture('comparison');
      await page.getByRole('button', {name:'위비 효율',exact:true}).tap();
      const segment = page.locator('.plan-distribution').getByRole('button', { name: '저축 100,000원 100.0%', exact: true });
      const segmentBox = await segment.boundingBox();
      expect(segmentBox).not.toBeNull();
      expect(segmentBox!.height).toBeGreaterThanOrEqual(44);
      const hitTarget = await segment.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const stack = el.parentElement!.getBoundingClientRect();
        return rect.top >= stack.top - 1 && rect.bottom <= stack.bottom + 1;
      });
      expect(hitTarget).toBe(true);
      await segment.tap();
      await expect(segment).toHaveAttribute('aria-pressed', 'true');
      const tooltip = page.locator('.plan-distribution').getByRole('tooltip');
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toHaveText('저축 · 100,000원 · 100.0%');
      await capture('graph-tooltip');
      await page.getByRole('button', {name:'이 배분안 선택',exact:true}).tap();
      await page.getByRole('button', {name:'금액·실행일 수정',exact:true}).tap();
      await expect(page.getByRole('heading',{name:'금액과 실행일 수정'})).toBeVisible();
      const balance = page.locator('.plan-edit-balance');
      await expect(balance).toBeVisible();
      await expect(balance).toHaveCSS('position', height <= 700 ? 'static' : 'sticky');
      const editable = page.locator('.plan-product-editor input:not([readonly])').first();
      await editable.tap();
      await expect(editable).toBeFocused();
      const unobscured = await editable.evaluate(el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width/2, r.top + r.height/2) === el;
      });
      expect(unobscured).toBe(true);
      await capture('edit');
    });
  });
}
