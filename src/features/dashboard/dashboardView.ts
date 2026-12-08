import type { ExecutionReceipt, PendingAction, PlanLine, PlanStatus } from '../../api/dashboard';

// 대시보드 화면 문구 변환. 서버 상태값을 고객이 읽는 말로 바꾸기만 하고 금액 계산은 하지 않는다.

export type StatusView = { label: string; tone: '' | 'is-done' | 'is-todo' | 'is-warn' | 'is-fail' };

export const PENDING_STATUS: Record<PendingAction['status'], StatusView> = {
  PENDING: { label: '실행 전', tone: 'is-todo' },
  PARTIALLY_EXECUTED: { label: '일부 성공', tone: 'is-warn' },
  DEFERRED: { label: '보류', tone: 'is-todo' },
  FAILED: { label: '실패', tone: 'is-fail' },
};

/** 서버는 한국 날짜 기준 실행 예정일 당일에만 직접 실행을 허용한다. */
export function pendingButton(item: PendingAction, today: string): { label: string; primary: boolean } {
  if (!item.dueDate) return { label: '일정 확인', primary: false };
  if (item.dueDate < today) return { label: '계획 확인', primary: false };
  if (item.dueDate === today) return { label: item.status === 'FAILED' ? '다시 실행' : '이어서 실행', primary: true };
  return { label: '일정 보기', primary: false };
}

export const LINE_LABEL: Record<PlanLine['category'], string> = {
  LIVING: '생활비',
  EXTRA_CASH: '추가 여유금',
  REQUIRED_DEBT: '필수 상환',
  EXTRA_DEBT: '대출 추가 상환',
  SAVING: '저축',
  INVESTMENT: '투자',
};

export const HISTORY_STATUS: Record<PlanStatus, string> = {
  READY_FOR_CONFIRMATION: '확정을 기다리고 있어요.',
  APPROVED: '배분안을 확정했어요.',
  PARTIALLY_EXECUTED: '일부 항목을 실행했어요.',
  COMPLETED: '모든 항목을 실행했어요.',
  BLOCKED: '실행이 멈춰 있어요. 확인이 필요해요.',
  CANCELLED: '취소된 배분이에요.',
};

export const RECEIPT_STATUS: Record<ExecutionReceipt['status'], StatusView> = {
  SUCCEEDED: { label: '완료', tone: 'is-done' },
  PARTIALLY_SUCCEEDED: { label: '일부 성공', tone: 'is-warn' },
  PENDING: { label: '진행 중', tone: 'is-todo' },
  FAILED: { label: '실패', tone: 'is-fail' },
  DEFERRED: { label: '보류', tone: 'is-todo' },
  UNKNOWN: { label: '결과 확인 필요', tone: 'is-warn' },
};

/** API-27은 실행 ID 오름차순으로 반환한다. asOf는 처리 완료 시각일 수 있어 재정렬하지 않는다. */
export function receiptsForLine(executions: ExecutionReceipt[], lineId: string) {
  return executions.filter(item => item.lineId === lineId);
}

/** 항목별 실행 상태. KEEP(통장에 유지)은 이체가 아니므로 성공으로 표시하지 않는다. */
export function lineStatus(line: PlanLine, executions: ExecutionReceipt[]): StatusView {
  if (line.timing === 'KEEP') return { label: '통장에 유지', tone: '' };
  const receipt = receiptsForLine(executions, line.lineId).at(-1);
  if (!receipt) return { label: '미실행', tone: 'is-todo' };
  // API-27의 잔여액은 서버가 계산한 현재 항목 잔여액이다. 개별 실행 성공과 항목 완료를 구분한다.
  if (receipt.status === 'SUCCEEDED' && receipt.remainingKrw !== 0) {
    return receipt.remainingKrw == null ? { label: '잔여 확인 필요', tone: 'is-warn' } : { label: '일부 성공', tone: 'is-warn' };
  }
  return RECEIPT_STATUS[receipt.status];
}
