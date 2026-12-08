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

async function start(principal?: number) {
  const { payroll, SALARY_ID, PRINCIPAL } = await import('./publicScenario');
  await request('put', '/settings/payroll', payroll(false));
  await request('post', '/onboarding/complete');
  const run = await request('post', '/runs', { salaryId: SALARY_ID, principalKrw: principal ?? PRINCIPAL });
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


it('발표일 12/10 실제 합성 Seed의 자산 합계·위험등급·점수와 지급일을 보존한다', async () => {
  const { assets, DEMO_DATE, calendar } = await import('./publicScenario');
  expect(DEMO_DATE).toBe('2026-12-10');
  const before=assets(false), after=assets(true,true);
  expect(before.groups.map(g=>[g.kind,g.amountKrw])).toEqual([['CASH',9800000],['SAVING',5400000],['INVESTMENT',8000000],['DEBT',85000000]]);
  expect(before.financialAssetsKrw).toBe(23200000);
  expect(before.netAssetsKrw).toBe(-61800000);
  expect(before.groups.reduce((n,g)=>n+(g.ratio??0),0)).toBeCloseTo(1,9);
  expect(before.holdings.map(h=>[h.riskGrade,h.internalScore,h.gradeSource])).toEqual([[5,2,'OFFICIAL'],[1,6,'OFFICIAL']]);
  expect(before.currentScore).toBeCloseTo(3.22222222,8);
  expect(before.classifiedKrw).toBe(14400000);
  expect(before.excludedKrw).toBe(8800000);
  expect(after.financialAssetsKrw).toBe(before.financialAssetsKrw);
  expect(after.netAssetsKrw).toBe(before.netAssetsKrw);
  expect(after.groups).toEqual(before.groups);
  expect(after.classifiedKrw).toBe(15450000);
  expect(after.excludedKrw).toBe(7750000);
  expect(after.currentScore).toBeCloseTo(47450000/15450000,8);
  expect(after.accounts.find(a=>a.accountRef==='P01-B001')).toMatchObject({balanceKrw:2400000,isLivingAccount:true});
  expect(after.accounts.find(a=>a.accountRef==='P01-SEC001')).toMatchObject({balanceKrw:2050000});
  expect(before.accounts.find(a=>a.accountRef==='P01-S-FREE')?.maturity?.date).toBe('2027-01-21');
  expect(calendar('2026-12',false).entries).toEqual(expect.arrayContaining([
    expect.objectContaining({date:'2026-12-10',label:'급여 입금',amountKrw:3200000,state:'POSTED'}),
    expect.objectContaining({date:'2026-12-21',label:'자동이체 예정',amountKrw:300000,state:'ESTIMATED'}),
    expect.objectContaining({date:'2026-12-30',label:'대출 상환 예정',amountKrw:500000}),
  ]));
  expect(calendar('2027-01',false).entries).toEqual(expect.arrayContaining([expect.objectContaining({date:'2027-01-04',amountKrw:300000}),expect.objectContaining({date:'2027-01-08',label:'급여 입금 예정'})]));
  expect(calendar('2026-12',true).entries.filter(e=>e.entryId==='demo-investment')).toEqual([expect.objectContaining({amountKrw:1050000,state:'POSTED'})]);
});

it.each([[2050000,1050000,0],[3000000,100000,950000]])('부분 원금 %i의 원안·미배분액·KEEP 승인 상태를 복원한다',async(principal,unallocated,surplus)=>{
  const id=await start(principal);
  const path='/runs/'+id;
  const state=await request('get',path);
  expect(state).toMatchObject({state:'READY',principalKrw:principal,unallocatedKrw:unallocated,currentQuestion:null});
  const cards=await request('get',path+'/candidates');
  for(const card of cards.candidates){
    expect(card.totalNewAllocationKrw).toBe(principal);
    expect(card.lines.reduce((sum:number,l:{amountKrw:number})=>sum+l.amountKrw,0)).toBe(principal);
    expect(card.lines.filter((l:{timing:string})=>l.timing!=='KEEP')).toHaveLength(0);
    expect(card.lines.filter((l:{category:string})=>l.category==='EXTRA_CASH').map((l:{amountKrw:number})=>l.amountKrw)).toEqual(surplus?[surplus]:[]);
  }
  const select={revision:1,factPackVersion:1,planVersion:0,candidateId:'demo-candidate-PUDDING'};
  await request('put',path+'/selection',select);
  const plan=await request('post',path+'/apply',{...select,expectedPlanVersion:0,salaryId:'demo-p01-salary',source:'CANDIDATE'});
  expect(plan).toMatchObject({principalKrw:principal,unallocatedKrw:unallocated});
  await request('post','/plans/demo-p01-plan/approvals',{planVersion:1,confirmed:true,confirmedQuotes:[]});
  vi.resetModules();
  expect((await request('get','/plans/demo-p01-plan')).plan).toMatchObject({principalKrw:principal,unallocatedKrw:unallocated,status:'APPROVED'});
  expect((await request('get','/dashboard')).pending).toEqual([]);
  expect((await request('get','/plans')).items[0]).toMatchObject({principalKrw:principal,actualExecutedKrw:0});
});

it('205만~310만 사이 미지원 조합도 명시적으로 거절하고 금액을 바꾸지 않는다',async()=>{
  const {payroll,SALARY_ID}=await import('./publicScenario');
  await request('put','/settings/payroll',payroll(false));await request('post','/onboarding/complete');
  for(const amount of [430000,2049999,2500000,3100001])await expect(request('post','/runs',{salaryId:SALARY_ID,principalKrw:amount})).rejects.toMatchObject({response:{status:422}});
  expect((await request('get','/dashboard')).availableSalaryId).toBe(SALARY_ID);
});


it('기관 연결 성공 응답과 자산 조회의 15개 원천 및 기준시각이 일치한다', async()=>{
  const {syncScopes,assets,AS_OF}=await import('./publicScenario');
  const {createMockSyncService}=await import('../payday/connect/mockSyncService');
  const {canContinue}=await import('../payday/connect/syncStatus');
  const scopes=syncScopes();
  expect(scopes).toHaveLength(15);
  expect(canContinue(scopes)).toBe(true);
  expect(scopes.map(s=>s.itemCount)).toEqual(assets(false).scopes.map(s=>s.itemCount));
  expect(scopes.every(s=>s.asOf===AS_OF)).toBe(true);
  const service=createMockSyncService({successScopes:scopes,delayMs:0});
  const started=await service.start({consentIds:['a','b','c']},'key');
  expect(await service.get(started.syncId)).toMatchObject({state:'COMPLETED',scopes});
});
