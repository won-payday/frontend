import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../app/serviceMode', () => ({ isDemoDocument: () => true }));

beforeEach(() => {
  sessionStorage.clear();
  vi.resetModules();
});
afterEach(() => { sessionStorage.clear(); });

async function request(method: string, url: string, data?: unknown) {
  const { demoAdapter } = await import('./demoAdapter');
  const config: InternalAxiosRequestConfig = { method, url, data, headers: new AxiosHeaders() };
  const response = await demoAdapter(config);
  return response.data.data;
}

async function start() {
  const { payroll, SALARY_ID, PRINCIPAL } = await import('./publicScenario');
  await request('put', '/settings/payroll', payroll(false));
  await request('post', '/onboarding/complete');
  const run = await request('post', '/runs', { salaryId: SALARY_ID, principalKrw: PRINCIPAL });
  await request('post', '/runs/'+run.runId+'/start', { revision: run.revision, planVersion: 0 });
  return run.runId as string;
}

describe('고정 공개 체험 어댑터', () => {
  it('지원하지 않는 URL 및 가입·푸시 요청은 로컬에서 거절한다', async () => {
    for (const url of ['/auth/signup', '/notifications/push', '//example.org/', 'https://example.org/']) {
      await expect(request('post', url)).rejects.toMatchObject({ response: { status: 422 } });
    }
  });

  it('현재 날짜별 P01 선택 원금, 필수 배정과 여유금이 각 후보의 합계와 일치한다', async () => {
    const { candidate, ROLES, PRINCIPAL, MANDATORY, SURPLUS } = await import('./publicScenario');
    expect(PRINCIPAL).toBe(3100000);
    expect(MANDATORY).toBe(2050000);
    expect(SURPLUS).toBe(1050000);
    for (const role of ROLES) {
      const lines = candidate(role).lines;
      expect(lines.reduce((sum, line) => sum + line.amountKrw, 0)).toBe(PRINCIPAL);
      expect(lines.filter(line => ['LIVING','REQUIRED_DEBT','SAVING'].includes(line.category)).reduce((sum, line) => sum + line.amountKrw, 0)).toBe(MANDATORY);
      expect(lines.filter(line => line.purpose === 'EXTRA_REPAYMENT')).toHaveLength(0);
    }
  });

  it('답변·선택·요청한 의견만 저장하고 새 모듈에서 복원한다', async () => {
    const id = await start();
    const base = '/runs/'+id;
    const question = await request('get', base);
    expect(question.state).toBe('NEEDS_INPUT');
    const ready = await request('post', base+'/questions/demo-variable-question/answers', { revision: 1, factPackVersion: null, answerType: 'SKIP' });
    expect(ready.speeches).toHaveLength(3);
    const body = { revision: 1, factPackVersion: 1, planVersion: 0, candidateId: 'demo-candidate-DOOJI', opponentRole: 'WIBEE' };
    await request('post', base+'/opinions', body);
    const repeated = await request('post', base+'/opinions', body);
    expect(repeated.speeches).toHaveLength(5);
    expect(repeated.opinions).toHaveLength(1);
    vi.resetModules();
    expect(await request('get', base)).toMatchObject({ opinions: repeated.opinions, speeches: repeated.speeches });
    expect(await request('get', '/plans')).toEqual({ items: [], nextCursor: null });
  });

  it('원안 승인 후 직접 입금만 한 번 반영하고 초기화 시 잔액이 복구된다', async () => {
    const id = await start();
    const base = '/runs/'+id;
    await request('post', base+'/questions/demo-variable-question/answers', { revision: 1, factPackVersion: null, answerType: 'SKIP' });
    const selection = { revision: 1, factPackVersion: 1, planVersion: 0, candidateId: 'demo-candidate-DOOJI' };
    await request('put', base+'/selection', selection);
    await request('post', base+'/apply', { ...selection, expectedPlanVersion: 0, salaryId: 'demo-p01-salary', source: 'CANDIDATE' });
    const plan = '/plans/demo-p01-plan';
    const body = { approvalId: 'demo-approval', planVersion: 1, requestedKrw: 1050000 };
    const execution = plan+'/items/demo-candidate-DOOJI-investment';
    await expect(request('post', execution+'/execution-check', body)).rejects.toMatchObject({ response: { status: 409 } });
    await request('post', plan+'/approvals', { planVersion: 1, confirmed: true, confirmedQuotes: [] });
    await expect(request('post', plan+'/items/demo-candidate-DOOJI-saving/execution-check', body)).rejects.toMatchObject({ response: { status: 422 } });
    const check = await request('post', execution+'/execution-check', body);
    expect(check.status).toBe('READY');
    const confirmed = { ...body, checkRef: check.checkRef, confirmed: true };
    await expect(request('post', execution+'/executions', confirmed)).resolves.toMatchObject({ executedKrw: 1050000, remainingKrw: 0, status: 'SUCCEEDED' });
    await expect(request('post', execution+'/executions', confirmed)).rejects.toMatchObject({ response: { status: 409 } });
    vi.resetModules();
    const assets = await request('get', '/assets');
    expect(assets.accounts.find((a: { accountRef: string }) => a.accountRef === 'P01-B001').balanceKrw).toBe(2400000);
    expect((await request('get', '/plans')).items).toHaveLength(1);
    const { resetDemoStorage } = await import('../../app/demoSession');
    sessionStorage.setItem('real-session-marker', 'keep');
    resetDemoStorage();
    vi.resetModules();
    expect((await request('get', '/assets')).accounts.find((a: { accountRef: string }) => a.accountRef === 'P01-B001').balanceKrw).toBe(3450000);
    expect(sessionStorage.getItem('real-session-marker')).toBe('keep');
    expect((await request('get', '/plans')).items).toHaveLength(0);
  });
});
