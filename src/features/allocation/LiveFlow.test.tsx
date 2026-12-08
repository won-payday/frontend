import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { PlanLine } from '../../api/dashboard';
import { PlanLineDetails, changeLabel, opinionButton, LiveRunPage, EditForm, LiveAnalysisProgress } from './LiveFlow';

const line: PlanLine = { lineId: 'line', category: 'SAVING', purpose: 'SAVING_DEPOSIT', targetAccountRef: null, targetRef: null, targetLabel: '테스트 적금', amountKrw: 100000, existingFundingKrw: 0, executionTotalKrw: 100000, executionDate: '2026-12-10', deadline: null, timing: 'WAIT', quoteRef: null, conditions: ['납입 한도 확인'], effects: [], certainty: 'CONFIRMED' };
it('서버 배분 대상과 실행일 및 조건을 표시한다', () => {
  render(<PlanLineDetails line={line} />);
  expect(screen.getByText('테스트 적금')).toBeInTheDocument();
  expect(screen.getByText('직접 실행 · 2026-12-10')).toBeInTheDocument();
  expect(screen.getByText('납입 한도 확인')).toBeInTheDocument();
});
it('KEEP 예정액을 직접 실행과 구분한다', () => {
  render(<PlanLineDetails line={{ ...line, timing: 'KEEP', executionTotalKrw: null }} />);
  expect(screen.getByText('기관 자동처리 예정 · 2026-12-10')).toBeInTheDocument();
  expect(screen.queryByText(/직접 실행/)).not.toBeInTheDocument();
});
it('의견 상태에 따라 중복 요청을 막고 재시도 가능 여부를 반영한다', () => {
  expect(opinionButton().disabled).toBe(false);
  for (const status of ['PENDING', 'RUNNING', 'COMPLETED']) expect(opinionButton({ status, issues: [] }).disabled).toBe(true);
  expect(opinionButton({ status: 'FAILED', issues: [{ code: 'ERROR', message: '오류', retryable: true }] }).disabled).toBe(false);
  expect(opinionButton({ status: 'FAILED', issues: [] }).disabled).toBe(true);
});
it('배정 변화의 부호를 금융 이익이나 손실로 해석하지 않는다', () => {
  expect([changeLabel(1), changeLabel(-1), changeLabel(0), changeLabel()]).toEqual(['증액 · ', '감액 · ', '금액 유지 · ', '']);
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { apiAnalysisService } from '../../api/analysis';

it('재분석 필요 상태에서는 이전 발표와 선택·수정·적용 화면을 표시하지 않는다', async () => {
  const get = vi.spyOn(apiAnalysisService, 'get').mockResolvedValue({
    runId: 'stale', revision: 2, planVersion: 0, factPackVersion: 1,
    mode: 'USER_EDIT', isCurrent: false, state: 'NEEDS_REANALYSIS', phase: 'PLAN',
    expiresAt: '2026-12-08T12:00:00+09:00', issues: [],
    currentQuestion: null, opinions: [], impact: null,
    speeches: [{ messageId: 'old', role: 'PUDDING', message: '이전 분석 발표' }],
  });
  try {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/allocation?runId=stale&salaryId=salary']}><LiveRunPage /></MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText(/최신 정보로 다시 분석/)).toBeInTheDocument();
    expect(screen.queryByText('이전 분석 발표')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '원안 최종 적용' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '대시보드에서 월급 다시 확인하기' })).toHaveAttribute('href', '/dashboard');
  } finally { get.mockRestore(); }
});

const living: PlanLine = { ...line, lineId: 'living', category: 'LIVING', purpose: 'LIVING_RESERVE', timing: 'KEEP', executionDate: null, executionTotalKrw: null, amountKrw: 1250000 };
const cash: PlanLine = { ...living, lineId: 'cash', category: 'EXTRA_CASH', purpose: 'EXTRA_CASH_RESERVE', amountKrw: 100000 };

it('생활비 하한 미달은 합계가 일치해도 차단하고 최초 금액 이상은 허용한다', () => {
  const submit = vi.fn();
  render(<EditForm originalLines={[living, cash]} initialLines={[living, cash]} principal={1350000} onSubmit={submit} />);
  const [livingInput, cashInput] = screen.getAllByRole('spinbutton');
  const compare = screen.getByRole('button', { name: '수정안 비교 요청' });
  expect(livingInput).toHaveAttribute('min', '1250000');
  fireEvent.change(livingInput, { target: { value: '1249999' } });
  fireEvent.change(cashInput, { target: { value: '100001' } });
  expect(compare).toBeDisabled();
  expect(livingInput).toHaveAttribute('aria-invalid', 'true');
  fireEvent.change(livingInput, { target: { value: '1260000' } });
  fireEvent.change(cashInput, { target: { value: '90000' } });
  expect(compare).toBeEnabled();
  fireEvent.click(compare);
  expect(submit).toHaveBeenCalledWith([{ lineId: 'living', amountKrw: 1260000, executionDate: null }, { lineId: 'cash', amountKrw: 90000, executionDate: null }]);
});

it('증액 후 다시 수정할 때 원안 하한을 유지하고 0원으로 제외된 항목을 복원할 수 있다', () => {
  const submit = vi.fn();
  render(<EditForm originalLines={[living, cash]} initialLines={[{ ...living, amountKrw: 1350000 }]} principal={1350000} onSubmit={submit} />);
  const [livingInput, cashInput] = screen.getAllByRole('spinbutton');
  expect(livingInput).toHaveAttribute('min', '1250000');
  expect(cashInput).toHaveValue(0);
  fireEvent.change(livingInput, { target: { value: '1250000' } });
  fireEvent.change(cashInput, { target: { value: '100000' } });
  fireEvent.click(screen.getByRole('button', { name: '수정안 비교 요청' }));
  expect(submit).toHaveBeenCalledWith([{ lineId: 'living', amountKrw: 1250000, executionDate: null }, { lineId: 'cash', amountKrw: 100000, executionDate: null }]);
});


it('실제 분석 상태에 따라 질문 대기와 계산 상태를 구분한다', () => {
  const { rerender } = render(<LiveAnalysisProgress personal={false} phase="ANALYZE" state="NEEDS_INPUT" asking />);
  expect(screen.getByRole('heading', { name: '한 가지 확인이 필요해요' })).toBeInTheDocument();
  expect(document.querySelector('.analysis-product-track')).toBeNull();
  rerender(<LiveAnalysisProgress personal={false} phase="ANALYZE" state="NEEDS_CALCULATION" asking={false} />);
  expect(screen.getByRole('heading', { name: '배분 금액을 다시 계산하고 있어요' })).toBeInTheDocument();
  expect(document.querySelector('.analysis-product-track')).toBeInTheDocument();
});

it('분석 단계가 바뀌면 장시간 대기 안내를 초기화하고 질문 중에는 표시하지 않는다', () => {
  vi.useFakeTimers();
  try {
    const { rerender } = render(<LiveAnalysisProgress personal={false} phase="ANALYZE" state="RUNNING" asking={false} />);
    const notice = /분석에 시간이 조금 더 걸리고 있어요/;
    act(() => { vi.advanceTimersByTime(11999); });
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByText(notice)).toBeInTheDocument();
    rerender(<LiveAnalysisProgress personal phase="MEETING" state="RUNNING" asking={false} />);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.getByText(notice)).toBeInTheDocument();
    rerender(<LiveAnalysisProgress personal phase="MEETING" state="NEEDS_INPUT" asking />);
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    rerender(<LiveAnalysisProgress personal phase="MEETING" state="RUNNING" asking={false} />);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.getByText(notice)).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});
