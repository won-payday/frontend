import type { DocumentId } from '../../api/consent';

export type ConsentId = 'terms' | 'bank' | 'card' | 'investment';
export const documentIds: Record<ConsentId, DocumentId> = { terms: 'SERVICE_TERMS', bank: 'BANK', card: 'CARD', investment: 'SECURITIES' };
export const consentOrder: ConsentId[] = ['terms', 'bank', 'card', 'investment'];

export function isConsentId(value: string | undefined): value is ConsentId {
  return consentOrder.some((id) => id === value);
}

export const consentDocuments: Record<ConsentId, {
  institution: string;
  recipient: string;
  title: string;
  type: string;
  purpose: string;
  items: string;
  period: string;
  decline: string;
}> = {
  terms: {
    institution: '우리은행',
    recipient: '해당 없음 (우리은행 자체 수집·이용)',
    title: '페이데이 서비스 이용약관',
    type: '서비스 약관',
    purpose: '우리WON 페이데이 서비스 제공, 이용자 식별 및 서비스 이용 관리',
    items: '회원 식별정보(아이디, 닉네임), 서비스 이용기록',
    period: '서비스 해지 시까지 (관계 법령에 따라 보존이 필요한 경우 해당 기간까지)',
    decline: '동의하지 않으면 페이데이를 이용할 수 없습니다.',
  },
  bank: {
    institution: '우리은행',
    recipient: '해당 없음 (우리은행 자체 수집·이용)',
    title: '개인(신용)정보 수집·이용 동의',
    type: '수집·이용',
    purpose: '급여 입금 확인, 월급 흐름 및 생활비 분석, 월급 배분안 제공',
    items: '입출금 거래내역, 계좌 잔액, 예·적금 및 대출 정보',
    period: '동의 철회 또는 서비스 해지 시까지 (관계 법령에 따라 보존이 필요한 경우 해당 기간까지)',
    decline: '동의하지 않으면 우리은행 정보를 연결할 수 없어 페이데이를 시작할 수 없습니다.',
  },
  card: {
    institution: '우리카드',
    recipient: '우리은행',
    title: '개인(신용)정보 제3자 제공 동의',
    type: '제3자 제공',
    purpose: '카드 결제 예정금액과 소비 흐름을 반영한 월급 배분안 제공',
    items: '카드 이용내역, 결제 예정금액, 할부 정보',
    period: '제공받은 날부터 동의 철회 또는 서비스 해지 시까지',
    decline: '동의하지 않으면 우리카드 정보를 연결할 수 없어 페이데이를 시작할 수 없습니다.',
  },
  investment: {
    institution: '우리투자증권',
    recipient: '우리은행',
    title: '개인(신용)정보 제3자 제공 동의',
    type: '제3자 제공',
    purpose: '보유 증권 자산 현황을 반영한 월급 배분안 제공',
    items: '증권계좌 정보, 보유 상품, 평가금액, 거래내역',
    period: '제공받은 날부터 동의 철회 또는 서비스 해지 시까지',
    decline: '동의하지 않으면 우리투자증권 정보를 연결할 수 없어 페이데이를 시작할 수 없습니다.',
  },
};

