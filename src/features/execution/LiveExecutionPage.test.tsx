import { expect, it } from 'vitest';
import type { ExecutionReceipt } from '../../api/dashboard';
import { recoverPendingReceipt } from './LiveExecutionPage';

const receipt = (executionId: string, status: ExecutionReceipt['status'], lineId = 'line'): ExecutionReceipt => ({
  executionId, lineId, status, requestedKrw: 100000, executedKrw: null, remainingKrw: null,
  asOf: '2026-12-08T03:00:00+09:00', reason: null, investmentFollowupAvailable: false,
});

it('과거 완료·실패 영수증만 있으면 진행 중 실행으로 연결하지 않는다', () => {
  expect(recoverPendingReceipt([receipt('old', 'PARTIALLY_SUCCEEDED'), receipt('failed', 'FAILED')], 'line')).toBeUndefined();
});

it('동일 항목의 유일한 미확정 영수증만 연결한다', () => {
  const pending = receipt('pending', 'PENDING');
  expect(recoverPendingReceipt([receipt('old', 'SUCCEEDED'), pending, receipt('other', 'PENDING', 'other-line')], 'line')).toEqual(pending);
  expect(recoverPendingReceipt([receipt('unknown', 'UNKNOWN')], 'line')?.executionId).toBe('unknown');
  expect(recoverPendingReceipt([pending, receipt('unknown', 'UNKNOWN')], 'line')).toBeUndefined();
});
