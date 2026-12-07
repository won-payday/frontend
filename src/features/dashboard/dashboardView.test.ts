import { expect, it } from 'vitest';
import type { ExecutionReceipt, PlanLine } from '../../api/dashboard';
import { lineStatus, receiptsForLine, pendingButton } from './dashboardView';

const line: PlanLine = {
  lineId: 'line-1', category: 'SAVING', purpose: 'SAVING_DEPOSIT',
  targetAccountRef: null, targetLabel: null, targetRef: null,
  amountKrw: 100000, existingFundingKrw: 0, executionTotalKrw: 100000,
  executionDate: '2026-12-08', deadline: null, timing: 'NOW',
  quoteRef: null, conditions: [], effects: [], certainty: 'CONFIRMED',
};
function receipt(id: string, status: ExecutionReceipt['status'], remainingKrw: number | null, asOf: string): ExecutionReceipt {
  return { executionId: id, lineId: line.lineId, status, requestedKrw: 100000,
    executedKrw: status === 'SUCCEEDED' ? 100000 : null, remainingKrw, asOf,
    reason: null, investmentFollowupAvailable: false };
}

it('처리 완료 시각과 요청 순서가 달라도 서버 실행 순서를 유지한다', () => {
  const first = receipt('older-request', 'SUCCEEDED', null, '2026-12-08T10:03:00+09:00');
  const latest = receipt('newer-request', 'PENDING', null, '2026-12-08T10:02:00+09:00');
  const other = { ...first, lineId: 'other' };
  expect(receiptsForLine([first, other, latest], line.lineId)).toEqual([first, latest]);
  expect(lineStatus(line, [first, other, latest]).label).toBe('진행 중');
});

it.each([
  [0, '완료'],
  [50000, '일부 성공'],
  [null, '잔여 확인 필요'],
] as const)('성공 영수증 잔여액 %s에 따른 항목 상태를 구분한다', (remaining, label) => {
  expect(lineStatus(line, [receipt('receipt', 'SUCCEEDED', remaining, '2026-12-08T10:00:00+09:00')]).label).toBe(label);
});

it('KEEP과 영수증 없는 항목은 실행 성공으로 표시하지 않는다', () => {
  expect(lineStatus({ ...line, timing: 'KEEP' }, []).label).toBe('통장에 유지');
  expect(lineStatus(line, []).label).toBe('미실행');
});

it.each([
  ['2026-12-07', 'PENDING', '계획 확인', false],
  ['2026-12-07', 'FAILED', '계획 확인', false],
  [null, 'FAILED', '일정 확인', false],
  ['2026-12-08', 'FAILED', '다시 실행', true],
  ['2026-12-08', 'PENDING', '이어서 실행', true],
  ['2026-12-09', 'FAILED', '일정 보기', false],
] as const)('실행일 %s 및 상태 %s에 맞는 버튼을 표시한다', (dueDate, status, label, primary) => {
  expect(pendingButton({ lineId: 'line', planId: 'plan', label: '저축', dueDate, status, amountKrw: 10000, remainingKrw: 10000 }, '2026-12-08')).toEqual({ label, primary });
});
