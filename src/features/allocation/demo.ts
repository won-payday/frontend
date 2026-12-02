import type { Presentation } from '../meeting/FriendsMeeting';
import type { PlanView, PlanLine, PreviewResult } from '../plan/PlanReview';
import type { AppliedPlan } from '../execution/ExecutionFlow';

// 독립적인 화면 시연용 응답. P01의 실제 분석 결과나 서버 계약 응답으로 사용하지 않는다.
export const salary = {
  employer: '우리기획',
  creditedDate: '11월 25일',
  amount: 3200000,
  available: 3200000,
};
export const question = {
  title: '주말에 여행 갈 돈을 챙기고 여유가 생겼어요.',
  scenario:
    '남은 20만 원은 당장 쓸 일이 없어요. 값이 오르내려도 얼마까지 투자해 둘래요?',
  choices: ['10만 원은 남겨둘래요!', '20만 원 모두 투자할래요!'],
} as const;
const names = ['푸딩', '위비', '두지'];
const roles = ['pudding', 'wibee', 'dooji'] as const;
const labels = ['통장에 유지', '대출 상환', '예·적금', '투자계좌'];
const colors = [
  'var(--viz-living)',
  'var(--viz-loan)',
  'var(--viz-saving)',
  'var(--viz-invest)',
];
const copy = [
  [
    '급지출을 대비한',
    '비상금 확보',
    '갑자기 쓸 돈이 생겨도 적금을 깨지 않아요.',
    '지금 저축할 수 있는 돈이 줄어요.',
    '저는 비상금을 조금 더 남기고 싶어요... 갑자기 쓸 일이 생길 수도 있잖아요.',
  ],
  [
    '수수료 아끼는',
    '추가 상환',
    '대출 원금을 일찍 줄여요.',
    '지금 쓸 수 있는 현금은 줄어요.',
    '약정 상환부터 챙겨야죠. 추가 상환은 수수료 조건까지 확인해요.',
  ],
  [
    '길게 보고 키우는',
    '투자 자금',
    '기존 정기이체에 투자금을 더 보태요.',
    '매수 뒤에는 가격이 떨어질 수 있어요.',
    '당장 쓸 돈은 남겼어. 기다릴 수 있는 돈만 투자계좌로 옮겨!',
  ],
];
const exchanges = [
  [
    ['', ''],
    [
      '비상금을 더 남기면 추가 상환에 쓸 돈은 줄어요.',
      '맞아요... 급한 지출에도 다시 빌리지 않게 두고 싶어요.',
    ],
    [
      '통장에 두면 투자할 기회는 줄지 않아?',
      '저는... 이번엔 비상금이 있는 쪽이 마음 편해요.',
    ],
  ],
  [
    [
      '대출을 더 갚고 갑자기 돈이 필요하면요...?',
      '생활비 확보 뒤에만 추가 상환해요. 순서를 지켰어요.',
    ],
    ['', ''],
    [
      '추가 상환보다 투자에 보태면 어때?',
      '투자 수익은 변하지만 갚은 원금은 확실히 줄어요.',
    ],
  ],
  [
    [
      '투자계좌에 옮긴 뒤 값이 떨어져도 괜찮을까요...?',
      '기다릴 수 있는 돈만 옮겨. 매수는 따로 결정해!',
    ],
    [
      '기존 정기이체까지 중복해서 넣은 건 아니죠?',
      '정기이체 100,000원은 이미 포함했어. 추가분만 옮겨!',
    ],
    ['', ''],
  ],
];
export function demoCandidates(
  principal: number,
  answer: number | null,
): Presentation[] {
  // 부분 원금과 질문 없는 응답까지 확인하기 위한 고정 fixture.
  const smaller = principal === 3100000;
  if (principal !== 3200000 && !smaller) return [];
  const values = [
    [smaller ? 1600000 : 1700000, 400000, 1000000, 100000],
    [smaller ? 1400000 : 1500000, 780000, 820000, 100000],
    [
      smaller ? 1400000 : 1500000,
      180000,
      answer === 1 ? 1220000 : 1320000,
      answer === 1 ? 300000 : 200000,
    ],
  ];
  return roles.map((role, i) => ({
    role,
    name: names[i],
    image: '/payday/' + role + '.svg',
    title: copy[i][0],
    highlight: copy[i][1],
    advantage: copy[i][2],
    drawback: copy[i][3],
    opening: copy[i][4],
    rows: values[i].map((amount, j) => ({
      amount,
      label: labels[j],
      color: colors[j],
      share: new Intl.NumberFormat('ko-KR', {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(amount / principal),
    })),
    opinions: Object.fromEntries(
      roles.map((r, j) => [
        r,
        { challenge: exchanges[i][j][0], reply: exchanges[i][j][1] },
      ]),
    ),
  }));
}
const accounts = [
  '급여통장',
  '우리 신용대출',
  '우리 신용대출',
  '우리 자유적금',
  '우리투자증권 종합계좌',
];
export function demoPlan(p: Presentation, total: number): PlanView {
  const [living, debt, saving, invest] = p.rows.map((r) => r.amount);
  const values = [living, 180000, debt - 180000, saving, invest];
  const ids = ['living', 'mandatory', 'extra', 'saving', 'invest'];
  return {
    name: p.name,
    total,
    benefit: p.advantage,
    cost: p.drawback,
    lines: [
      '통장에 유지',
      '약정 원리금',
      '대출 추가 상환',
      '적금',
      '투자계좌',
    ].map((label, i) => ({
      id: ids[i],
      label,
      account: accounts[i],
      amount: values[i],
      date: i === 2 ? '2026-12-02' : i === 1 ? '2026-11-30' : '2026-11-25',
    })),
  };
}
// 아래 두 함수는 모의 응답 생성 전용. 실연동 시 서버 미리보기·실행 항목 응답으로 교체한다.
export function demoPreview(plan: PlanView, lines: PlanLine[]): PreviewResult {
  if (
    lines.some((l) => !Number.isSafeInteger(l.amount) || l.amount < 0) ||
    lines.reduce((sum, l) => sum + l.amount, 0) !== plan.total
  )
    return { ok: false, reason: '합계를 이번 배분액에 맞춰 주세요.' };
  if (
    lines[0].amount < 1400000 ||
    lines[1].amount !== 180000 ||
    lines[2].amount > 600000 ||
    lines[3].amount > 1500000 ||
    lines[4].amount < 100000
  )
    return {
      ok: false,
      reason:
        '생활비 140만 원, 약정 원리금 18만 원, 정기이체 10만 원을 확인해 주세요. 추가 상환 한도는 60만 원, 적금 한도는 150만 원이에요.',
    };
  if (lines[2].date < '2026-11-25' || lines[2].date >= '2026-12-25')
    return { ok: false, reason: '이번 급여 주기 안에서 상환일을 골라 주세요.' };
  return {
    ok: true,
    plan: {
      ...plan,
      lines,
      benefit: '선택한 금액과 일정으로 이번 월급을 나눠요.',
      cost: '금액을 늘린 항목만큼 다른 항목의 여유가 줄어요.',
    },
  };
}
export function demoApplied(plan: PlanView): AppliedPlan {
  const items = plan.lines
    .filter((l) => l.id !== 'living')
    .map((l) => ({
      ...l,
      name: l.label,
      amount:
        l.id === 'saving'
          ? Math.max(0, l.amount - 200000)
          : l.id === 'invest'
            ? l.amount - 100000
            : l.amount,
      available: l.date === '2026-11-25',
    }))
    .filter((l) => l.amount > 0);
  return {
    name: plan.name,
    total: plan.total,
    lines: plan.lines,
    items,
    approved: false,
    completed: [],
  };
}
