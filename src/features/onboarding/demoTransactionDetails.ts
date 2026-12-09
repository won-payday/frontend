import type { ClassificationCategory } from '../../api/onboarding';

/**
 * 거래 용도 확인 카드에 보여줄 추가 정보 (시연용 Mock).
 * 기획(F08)은 출금 통장·받는 분·매월 반복일·비고·거래별 후보 분류를 보여주라고 하지만,
 * 현재 API-08 응답(transactionId·date·label·amountKrw)에는 없는 값이라 백엔드 확인 전까지 여기서만 채운다.
 * 정보가 없는 거래는 API 값(이름·거래일)과 전체 선택지만 보여준다.
 */
export type DemoTransactionDetail = {
  account: string;
  counterparty: string;
  repeatDay: number | null;
  memo: string;
  candidates: ClassificationCategory[];
};

export const DEMO_TRANSACTION_DETAILS: Record<string, DemoTransactionDetail> = {
  'P01-TX-1112': { account: '우리 급여통장 · 4821', counterparty: '이서진', repeatDay: 12, memo: '', candidates: ['FIXED_LIVING', 'TRANSFER_DUPLICATE'] },
};

export const ALL_CANDIDATES: ClassificationCategory[] = ['FIXED_LIVING', 'FIXED_SAVING_INVESTMENT', 'FIXED_DEBT', 'VARIABLE_INCLUDED', 'VARIABLE_EXCLUDED', 'TRANSFER_DUPLICATE'];
