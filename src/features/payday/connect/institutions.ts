import { ChartNoAxesCombined, CreditCard, Landmark, type LucideIcon } from 'lucide-react';
import type { InstitutionCode } from '../../../api/sync';

export type DetailRow = { label: string; sub?: string; amountKrw?: number; text?: string };

export interface InstitutionView {
  code: InstitutionCode;
  name: string;
  Icon: LucideIcon;
  /** 연결된 계좌 정보(시연용 Mock). 첫 줄은 대표 계좌 */
  details: DetailRow[];
}

// 펼침 영역의 계좌 정보는 12/3 시연용 Mock이다. 값은 '페이데이_월급시연_ui 수정 후' 목업과 같다.
// 12/4 실제 연동 시 API-05(GET /assets)의 accounts·holdings로 바꾼다.
// 카드 미납금은 현재 API 계약에 없는 값이라 백엔드 확인이 필요하다.
export const INSTITUTION_VIEWS: InstitutionView[] = [
  {
    code: 'BANK',
    name: '우리은행',
    Icon: Landmark,
    details: [
      { label: '우리 급여통장 · 4821', sub: '위험등급 6등급', amountKrw: 350000 },
      { label: '우리 자유적금 · 2094', sub: '위험등급 6등급', amountKrw: 2600000 },
      { label: '은행에 모은 돈', amountKrw: 2950000 },
      { label: '우리 신용대출 · 7316 · 남은 대출', amountKrw: 4500000 },
    ],
  },
  {
    code: 'CARD',
    name: '우리카드',
    Icon: CreditCard,
    details: [
      { label: '우리카드 · 0921', text: '연결됨' },
      { label: '미납금', amountKrw: 40000 },
    ],
  },
  {
    code: 'SECURITIES',
    name: '우리투자증권',
    Icon: ChartNoAxesCombined,
    details: [
      { label: '우리투자증권 종합계좌 · 6582', amountKrw: 1600000 },
      { label: '원화 예수금', sub: '위험등급 6등급', amountKrw: 100000 },
      { label: '국내 초단기 국채 ETF', sub: '위험등급 5등급', amountKrw: 500000 },
      { label: '국내 주식지수 ETF', sub: '위험등급 2등급', amountKrw: 1000000 },
    ],
  },
];
