import type { Account, AssetGroupKind, Assets, ClassificationCategory, Expense, Holding } from '../../api/onboarding';

// 서버 값을 화면 문구로 바꾸는 함수 모음. 금액·비중·점수를 새로 계산하지 않는다.

export const GROUP_VIEWS: Record<AssetGroupKind, { label: string; color: string }> = {
  CASH: { label: '급여통장·예수금', color: 'var(--ob-cash)' },
  SAVING: { label: '저축', color: 'var(--ob-saving)' },
  INVESTMENT: { label: '투자', color: 'var(--ob-invest)' },
  DEBT: { label: '대출 잔액', color: 'var(--ob-debt)' },
};

/** 목업과 같은 범례 순서 */
export const GROUP_ORDER: AssetGroupKind[] = ['SAVING', 'CASH', 'INVESTMENT', 'DEBT'];

export function accountName(account: Pick<Account, 'label' | 'maskedNumber'>) {
  return account.maskedNumber ? `${account.label} · ${account.maskedNumber}` : account.label;
}

/** 상품 등급 기준표: 펀드·ETF는 상품 공시, 나머지는 페이데이 기준 (시연 HTML과 같은 표) */
export const GRADE_RULES: [string, string][] = [
  ['펀드·ETF (상품별 공시)', '1~6등급'],
  ['급여통장, 원화 일반 예·적금·예수금', '6등급'],
  ['국내 국고채', '6등급'],
  ['국내 일반 상장 보통주', '2등급'],
  ['해외 일반 상장 보통주', '1등급'],
  ['국내 일반 선순위 회사채 · AA− 이상', '5등급'],
  ['국내 일반 선순위 회사채 · A대', '4등급'],
  ['국내 일반 선순위 회사채 · BBB대', '3등급'],
  ['국내 일반 선순위 회사채 · BB대', '2등급'],
  ['국내 일반 선순위 회사채 · B+ 이하 또는 공식 무등급', '1등급'],
];

export function accountGrade(account: Account) {
  return account.riskGrade == null ? '위험등급 미확인' : `위험등급 ${account.riskGrade}등급`;
}

function gradeSourceLabel(source: string | null | undefined, grade: number | null | undefined) {
  if (grade == null) return undefined;
  return source === 'OFFICIAL' ? '상품 공시' : source === 'PAYDAY_RULE' ? '페이데이 기준' : '등급 출처 미확인';
}

export type HoldingRow = { key: string; name: string; grade: string; gradeSourceLabel?: string; amount: number | null; group: AssetGroupKind };

/**
 * '상세 보유 상품 보기' 목록. 계좌(급여통장·예적금·예수금)는 기준표의 6등급,
 * 보유 상품은 서버의 위험등급(없으면 미확인), 대출은 등급 대상 외로 표시한다.
 */
export function holdingRows(assets: Assets): HoldingRow[] {
  const accounts = assets.accounts.map((account): HoldingRow => ({
    key: account.accountRef,
    name: account.kind === 'SECURITIES' && !account.label.includes('예수금') ? `${accountName(account)} · 예수금` : accountName(account),
    grade: accountGrade(account),
    gradeSourceLabel: gradeSourceLabel(account.gradeSource, account.riskGrade),
    amount: account.balanceKrw,
    group: account.kind === 'SAVING' ? 'SAVING' : 'CASH',
  }));
  const holdings = assets.holdings.map((holding: Holding): HoldingRow => ({
    key: holding.holdingRef,
    name: holding.label,
    grade: holding.riskGrade == null ? '위험등급 미확인' : `위험등급 ${holding.riskGrade}등급`,
    gradeSourceLabel: gradeSourceLabel(holding.gradeSource, holding.riskGrade),
    amount: holding.valuationKrw,
    group: 'INVESTMENT',
  }));
  const debt: HoldingRow[] = assets.debtKrw === 0 ? [] : [{ key: 'debt', name: '대출 잔액', grade: '위험등급 대상 외 · 대출', amount: assets.debtKrw, group: 'DEBT' }];
  return [...accounts, ...holdings, ...debt];
}

export function formatRatio(ratio: number | null) {
  return ratio == null ? '확인 중' : `${(ratio * 100).toFixed(1)}%`;
}

/** '11/25 기준' */
export function formatAsOf(asOf: string | null) {
  if (!asOf) return null;
  const [, month, day] = asOf.slice(0, 10).split('-');
  return `${Number(month)}/${Number(day)} 기준`;
}

const PROFILE_LEVELS = [
  '지금은 원금 변동이 작은 상품을 중심으로 돈을 모으고 계세요.',
  '안정적인 상품에 무게를 두면서 일부는 투자 상품으로 운용하고 계세요.',
  '안정적인 상품과 가격이 오르내리는 상품을 함께 보유하고 계세요.',
  '안정적으로 보관하는 돈보다 가격 변동을 감수하는 투자에 더 무게를 두고 계세요.',
  '현재 보유한 돈의 대부분을 가격 변동이 큰 상품에 투자하고 계세요.',
];

/** 서버 currentScore(1~6)를 막대 위 위치(0~100%)와 설명으로 바꾼다. 점수 숫자는 화면에 내보내지 않는다. */
export function profilePosition(score: number | null) {
  if (score == null || score < 1 || score > 6) return null;
  const location = (score - 1) / 5;
  return { percent: location * 100, description: PROFILE_LEVELS[Math.round(location * 4)] };
}

/** 정기지출 중 고객이 추가·수정하는 생활비만 (기획 F07). 기관 일정은 조회 전용. */
export const LIVING_CODES: Record<string, NonNullable<Expense['itemType']>> = {
  월세: 'RENT',
  관리비: 'MAINTENANCE_FEE',
  도시가스: 'GAS',
  전기요금: 'ELECTRICITY',
  수도요금: 'WATER',
  통신비: 'TELECOM',
  보험료: 'INSURANCE',
  '정기 생활비': 'LIVING_TRANSFER',
};
export const LIVING_ITEMS = Object.keys(LIVING_CODES);
export const LIVING_OTHER = '생활비 · 기타';

export const INSTITUTION_SCHEDULE_LABEL: Record<Exclude<Expense['purpose'], 'LIVING'>, string> = {
  CARD: '카드대금',
  SAVING_INVESTMENT: '저축·투자',
  DEBT: '대출 상환',
  OTHER: '기타',
};

/** '12/23' */
export function formatMonthDay(date: string | null) {
  if (!date) return null;
  const [, month, day] = date.slice(0, 10).split('-');
  return `${Number(month)}/${Number(day)}`;
}

export const CATEGORY_CHOICES: Record<ClassificationCategory, string> = {
  FIXED_LIVING: '생활비로 보냈어요',
  FIXED_SAVING_INVESTMENT: '저축·투자한 돈이에요',
  FIXED_DEBT: '대출을 갚았어요',
  VARIABLE_INCLUDED: '평소 생활비예요',
  VARIABLE_EXCLUDED: '이번 한 번 쓴 돈이에요',
  TRANSFER_DUPLICATE: '내 통장으로 옮겼어요',
  SALARY: '월급이에요',
  OTHER_INCOME: '월급이 아니에요',
  UNKNOWN: '잘 모르겠어요',
};

export const PAYDAY_RULE_NOTICE = '지정한 날짜가 없는 달은 말일로, 주말·공휴일은 직전 영업일로 적용해요.';
