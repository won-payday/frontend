import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { apiDashboardService, type Salary } from '../../api/dashboard';
import { apiAnalysisService, workflowApi, WorkflowRejected, type AnalysisRun } from '../../api/analysis';
import { SessionContext } from '../../app/SessionContext';
import { readRunReference, saveRunReference, clearRunReferences } from '../allocation/runReference';
import { LiveSalaryPage } from './LiveSalaryPage';

afterEach(() => { vi.restoreAllMocks(); clearRunReferences(); });

function renderSalary(detail: Partial<Salary>, userId?: string, remainingMode = false) {
  vi.spyOn(apiDashboardService, 'getSalary').mockResolvedValue({
    salaryId: 'salary', employerLabel: '우리기획', creditedAt: null, creditedDate: '2026-12-07',
    amountKrw: 1000000, selectableMaxKrw: 1000000, currency: 'KRW', existingPlanId: null,
    eligibility: 'ELIGIBLE', requiredReserveKrw: 0, allocatableSurplusKrw: 1000000,
    allocationRecommended: true, allocationRecommendationStatus: 'RECOMMENDED', ...detail,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SessionContext.Provider value={{ isAuthenticated: true, userId, signIn: vi.fn(), signOut: vi.fn() }}>
        <MemoryRouter initialEntries={['/payday?salaryId=salary' + (remainingMode ? '&mode=remaining' : '')]}><LiveSalaryPage /></MemoryRouter>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
}

it.each<[Partial<Salary>, string]>([
  [{ eligibility: 'UNCONFIRMED', selectableMaxKrw: null }, '배분할 수 있는 금액을 확인하지 못했어요.'],
  [{ eligibility: 'UNAVAILABLE', selectableMaxKrw: 0 }, '이번에 배분할 수 있는 금액은 0원이에요.'],
])('API-13 한도 상태를 구분한다 (%j)', async (detail, message) => {
  renderSalary(detail);
  expect(await screen.findByText(message)).toBeInTheDocument();
});

it('기적용 급여를 기존 계획 확인 경로에 연결한다', async () => {
  renderSalary({ eligibility: 'ALREADY_PLANNED', selectableMaxKrw: null, existingPlanId: 'plan/1' });
  expect(await screen.findByRole('link', { name: '기존 배분 계획 확인하기' })).toHaveAttribute('href', '/execution?planId=plan%2F1');
});

it('시작 응답 유실 후 RUN_NOT_AVAILABLE이면 기존 요청 잠금을 풀고 새 분석을 허용한다', async () => {
  const create = vi.spyOn(apiAnalysisService, 'create').mockResolvedValue({
    runId: 'expired-run', salaryId: 'salary', principalKrw: 1000000, unallocatedKrw: 0,
    planVersion: 1, revision: 1, expiresAt: '2026-12-07T12:00:00+09:00',
  });
  const start = vi.spyOn(apiAnalysisService, 'start')
    .mockRejectedValueOnce(new Error('통신 오류'))
    .mockRejectedValueOnce(new WorkflowRejected('세션 만료', 404, 'RUN_NOT_AVAILABLE'));
  renderSalary({});
  fireEvent.click(await screen.findByRole('button', { name: '내 월급 나눠 보기' }));
  const retry = await screen.findByRole('button', { name: /같은 분석 요청 다시 시도/ });
  await waitFor(() => expect(retry).toBeEnabled());
  fireEvent.click(retry);
  expect(await screen.findByText(/새로 분석해 주세요/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /같은 분석 요청 다시 시도/ })).not.toBeInTheDocument();
  expect(create).toHaveBeenCalledTimes(1);
  expect(start.mock.calls[0][1]).toBe(start.mock.calls[1][1]);
  await waitFor(() => expect(screen.getByRole('button', { name: '내 월급 나눠 보기' }).closest('[inert]')).toBeNull());
});

it('API-14 응답의 세션 참조는 시작 응답 유실 전에도 보존한다', async () => {
  vi.spyOn(apiAnalysisService, 'create').mockResolvedValue({
    runId: 'run-ref', salaryId: 'salary', principalKrw: 1000000, unallocatedKrw: 0,
    planVersion: 0, revision: 1, expiresAt: '2026-12-08T12:00:00+09:00',
  });
  vi.spyOn(apiAnalysisService, 'start').mockRejectedValue(new Error('통신 오류'));
  renderSalary({}, 'user_1');
  fireEvent.click(await screen.findByRole('button', { name: '내 월급 나눠 보기' }));
  await screen.findByRole('button', { name: /같은 분석 요청 다시 시도/ });
  expect(readRunReference('user_1', 'salary')).toBe('run-ref');
  expect(readRunReference('user_2', 'salary')).toBeNull();
});

it('배분 가능액이 최소 20만원보다 적어도 입력 화면을 유지하고 제출만 막는다', async () => {
  renderSalary({ selectableMaxKrw: 199999 });
  expect(await screen.findByText('최소 20만원부터 배분할 수 있어요.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '나눌 금액' })).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('button', { name: '내 월급 나눠 보기' })).toBeDisabled();
});

it('500원과 199999원은 차단하고 200000원부터 요청할 수 있다', async () => {
  const create = vi.spyOn(apiAnalysisService, 'create').mockRejectedValue(new Error('통신 오류'));
  renderSalary({});
  const input = await screen.findByRole('textbox', { name: '나눌 금액' });
  const button = screen.getByRole('button', { name: '내 월급 나눠 보기' });
  fireEvent.focus(input);
  for (const amount of ['500', '199999']) {
    fireEvent.change(input, { target: { value: amount } });
    expect(button).toBeDisabled();
    expect(screen.getByText('최소 20만원부터 배분할 수 있어요.')).toHaveClass('salary-hint--error');
    fireEvent.click(button);
  }
  expect(create).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '200000' } });
  expect(button).toBeEnabled();
  expect(screen.queryByText('최소 20만원부터 배분할 수 있어요.')).not.toBeInTheDocument();
  fireEvent.click(button);
  await waitFor(() => expect(create).toHaveBeenCalledWith('salary', 200000, expect.any(String), expect.any(AbortSignal)));
});

function previousRun(state: string, phase: string): AnalysisRun {
  return { runId: 'previous', revision: 2, planVersion: 0, factPackVersion: phase === 'COMPLETE' ? 2 : null,
    mode: 'INITIAL', isCurrent: true, state, phase, expiresAt: '2026-12-08T12:00:00+09:00',
    issues: [], currentQuestion: null, opinions: [], speeches: [], impact: null };
}
function mockNewAnalysis() {
  const create = vi.spyOn(apiAnalysisService, 'create').mockResolvedValue({
    runId: 'new-run', salaryId: 'salary', principalKrw: 1000000, unallocatedKrw: 0,
    planVersion: 0, revision: 1, expiresAt: '2026-12-08T12:00:00+09:00',
  });
  const start = vi.spyOn(apiAnalysisService, 'start').mockResolvedValue({ ...previousRun('RUNNING', 'ANALYZE'), runId: 'new-run' });
  return { create, start };
}

it.each(['NEEDS_INPUT', 'RUNNING', 'FAILED', 'BLOCKED'])('미완료 %s 재진입은 새 원금 입력으로 시작한다', async state => {
  saveRunReference('user_1', 'salary', 'previous');
  vi.spyOn(apiAnalysisService, 'get').mockResolvedValue(previousRun(state, 'ANALYZE'));
  const cancel = vi.spyOn(workflowApi, 'cancel').mockResolvedValue({ runId: 'previous', cancelled: true });
  const { create, start } = mockNewAnalysis();
  renderSalary({}, 'user_1');
  const submit = await screen.findByRole('button', { name: '내 월급 나눠 보기' });
  expect(screen.queryByRole('button', { name: '이어서 보기' })).not.toBeInTheDocument();
  expect(cancel).not.toHaveBeenCalled();
  fireEvent.click(submit);
  await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  expect(cancel).toHaveBeenCalledWith('previous', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
  expect(readRunReference('user_1', 'salary')).toBe('new-run');
});

it('완료된 분석은 명시적 삭제 없이 API-14로 재분석한다', async () => {
  saveRunReference('user_1', 'salary', 'previous');
  vi.spyOn(apiAnalysisService, 'get').mockResolvedValue(previousRun('READY', 'COMPLETE'));
  const cancel = vi.spyOn(workflowApi, 'cancel').mockResolvedValue({ runId: 'previous', cancelled: true });
  const { create, start } = mockNewAnalysis();
  renderSalary({}, 'user_1');
  expect(await screen.findByRole('button', { name: '이어서 보기' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: '다시 분석하기' }));
  const submit = await screen.findByRole('button', { name: '내 월급 나눠 보기' });
  expect(cancel).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(submit);
  await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  expect(cancel).not.toHaveBeenCalled();
});

it('취소 응답 유실 시 이전 UUID가 없음을 확인한 뒤에만 새 분석을 생성한다', async () => {
  saveRunReference('user_1', 'salary', 'previous');
  vi.spyOn(apiAnalysisService, 'get').mockResolvedValue(previousRun('NEEDS_INPUT', 'ANALYZE'));
  const cancel = vi.spyOn(workflowApi, 'cancel').mockRejectedValueOnce(new Error('통신 오류'))
    .mockRejectedValueOnce(new WorkflowRejected('세션 없음', 404, 'RUN_NOT_AVAILABLE'));
  const { create, start } = mockNewAnalysis();
  renderSalary({}, 'user_1');
  fireEvent.click(await screen.findByRole('button', { name: '내 월급 나눠 보기' }));
  const retry = await screen.findByRole('button', { name: /같은 분석 요청 다시 시도/ });
  await waitFor(() => expect(retry).toBeEnabled());
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenCalledTimes(1);
});


it('완료 분석의 새 원금 요청이 거절되면 기존 분석 참조를 유지한다', async () => {
  saveRunReference('user_1', 'salary', 'previous');
  vi.spyOn(apiAnalysisService, 'get').mockResolvedValue(previousRun('READY', 'COMPLETE'));
  const cancel = vi.spyOn(workflowApi, 'cancel');
  const create = vi.spyOn(apiAnalysisService, 'create').mockRejectedValue(new WorkflowRejected('배분 금액을 확인해 주세요.', 422, 'EXCEEDS_AVAILABLE'));
  renderSalary({}, 'user_1');
  fireEvent.click(await screen.findByRole('button', { name: '다시 분석하기' }));
  fireEvent.click(await screen.findByRole('button', { name: '내 월급 나눠 보기' }));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  await screen.findByText('배분 금액을 확인해 주세요.');
  expect(cancel).not.toHaveBeenCalled();
  expect(readRunReference('user_1', 'salary')).toBe('previous');
});


it.each([false, true])('실제 급여 API 필수액 경계 %s에서 원금 제출을 검증한다', async remainingMode => {
  const create = vi.spyOn(apiAnalysisService, 'create').mockRejectedValue(new Error('통신 오류'));
  renderSalary({ amountKrw: 3200000, selectableMaxKrw: 2300000, requiredReserveKrw: 1500000,
    allocatableSurplusKrw: 800000 }, undefined, remainingMode);
  const input = await screen.findByRole('textbox', { name: '나눌 금액' });
  const submit = screen.getByRole('button', { name: remainingMode ? '남은 돈 나눠 보기' : '내 월급 나눠 보기' });
  expect(apiDashboardService.getSalary).toHaveBeenCalledWith('salary', expect.any(AbortSignal), true);
  expect(screen.getByText('1,500,000원', { selector: 'dd' })).toBeInTheDocument();
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '1499999' } });
  expect(submit).toBeDisabled();
  fireEvent.change(input, { target: { value: '2300001' } });
  expect(submit).toBeDisabled();
  expect(create).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '1500000' } });
  expect(submit).toBeEnabled();
  const remaining = screen.getByText('급여통장에 남길 월급').closest('#salary-minimum-error');
  expect(remaining).toHaveTextContent(/^급여통장에 남길 월급 800,000원$/);
  expect(screen.getByText('800,000원', { selector: 'strong' })).toBeVisible();
  fireEvent.click(submit);
  await waitFor(() => expect(create).toHaveBeenCalledWith('salary', 1500000, expect.any(String), expect.any(AbortSignal)));
});

it('권장 응답 누락은 0원으로 간주하지 않고 재확인을 제공한다', async () => {
  const create = vi.spyOn(apiAnalysisService, 'create');
  renderSalary({ requiredReserveKrw: undefined, allocationRecommended: undefined, allocationRecommendationStatus: undefined });
  expect(await screen.findByText('필수 배정 예상액을 확인하지 못했어요.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '내 월급 나눠 보기' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '월급 정보 다시 확인' })).toBeEnabled();
  expect(create).not.toHaveBeenCalled();
});

it('서버가 원금 한도 초과를 거절하면 추천 정보를 다시 조회한다', async () => {
  const create = vi.spyOn(apiAnalysisService, 'create').mockRejectedValue(new WorkflowRejected('월급 한도를 다시 확인해 주세요.', 422, 'INSUFFICIENT_FUNDS'));
  renderSalary({});
  const getSalary = vi.mocked(apiDashboardService.getSalary);
  getSalary.mockResolvedValueOnce({
    salaryId: 'salary', employerLabel: '우리기획', creditedAt: null, creditedDate: '2026-12-07',
    amountKrw: 1000000, selectableMaxKrw: 800000, currency: 'KRW', existingPlanId: null,
    eligibility: 'ELIGIBLE', requiredReserveKrw: 500000, allocationRecommended: true,
    allocationRecommendationStatus: 'RECOMMENDED', allocatableSurplusKrw: 300000,
  });
  // 최초 조회의 기본 응답을 읽고 나서 변경된 상한을 다음 재조회에 반환한다.
  const submit = await screen.findByRole('button', { name: '내 월급 나눠 보기' });
  fireEvent.click(submit);
  await waitFor(() => expect(getSalary).toHaveBeenCalledTimes(2));
  expect(create).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('배분 가능한 금액을 초과했어요.')).toBeInTheDocument();
  expect(submit).toBeDisabled();
});
