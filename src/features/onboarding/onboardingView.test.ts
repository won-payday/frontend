import { describe, expect, it } from 'vitest';
import type { Assets } from '../../api/onboarding';
import { createMockOnboardingService } from './mockOnboardingService';
import { formatAsOf, formatRatio, holdingRows, profilePosition } from './onboardingView';

async function mockAssets(): Promise<Assets> {
  return createMockOnboardingService({ delayMs: 0 }).getAssets();
}

describe('profilePosition', () => {
  it('서버 점수(1~6)를 막대 위치로만 바꾸고, 미산출이면 null을 준다', () => {
    expect(profilePosition(1)?.percent).toBe(0);
    expect(profilePosition(6)?.percent).toBe(100);
    expect(profilePosition(2.07)?.percent).toBeCloseTo(21.4, 1);
    expect(profilePosition(null)).toBeNull();
    expect(profilePosition(0)).toBeNull();
    expect(profilePosition(7)).toBeNull();
  });
});

describe('holdingRows', () => {
  it('계좌와 보유 상품은 서버 위험등급, 대출은 등급 대상 외로 표시한다', async () => {
    const rows = holdingRows(await mockAssets());
    expect(rows.find((row) => row.name === '우리 급여통장 · 4821')?.grade).toBe('위험등급 6등급');
    expect(rows.find((row) => row.name === '국내 주식지수 ETF')?.grade).toBe('위험등급 2등급');
    expect(rows.find((row) => row.name === '대출 잔액')).toMatchObject({ grade: '위험등급 대상 외 · 대출', amount: 4500000, group: 'DEBT' });
  });

  it('서버 위험등급이 없는 상품은 미확인으로 두고, 평가액이 없으면 0이 아니라 null을 유지한다', async () => {
    const assets = await mockAssets();
    const rows = holdingRows({ ...assets, holdings: [{ ...assets.holdings[0], riskGrade: null, officialRiskGrade: null, valuationKrw: null }] });
    expect(rows.find((row) => row.name === '국내 초단기 국채 ETF')).toMatchObject({ grade: '위험등급 미확인', amount: null });
  });

  it('공시 등급이 없어도 서버가 제공한 위험등급을 그대로 표시한다', async () => {
    const assets = await mockAssets();
    const rows = holdingRows({ ...assets, holdings: [
      { ...assets.holdings[0], label: '국내 일반 주식', riskGrade: 2, officialRiskGrade: null, internalScore: 5, gradeSource: 'PAYDAY_RULE' },
      { ...assets.holdings[1], label: '국고채', riskGrade: 6, officialRiskGrade: null, internalScore: 1, gradeSource: 'PAYDAY_RULE' },
    ] });
    expect(rows.find((row) => row.name === '국내 일반 주식')?.grade).toBe('위험등급 2등급');
    expect(rows.find((row) => row.name === '국고채')?.grade).toBe('위험등급 6등급');
  });

  it('대출이 확인된 0원이면 대출 행을 빼고, 미확인(null)이면 남긴다', async () => {
    const assets = await mockAssets();
    expect(holdingRows({ ...assets, debtKrw: 0 }).some((row) => row.group === 'DEBT')).toBe(false);
    expect(holdingRows({ ...assets, debtKrw: null }).find((row) => row.group === 'DEBT')?.amount).toBeNull();
  });
});

it('비중과 기준일을 화면 문구로 바꾼다', () => {
  expect(formatRatio(0.497238)).toBe('49.7%');
  expect(formatRatio(null)).toBe('확인 중');
  expect(formatAsOf('2026-11-25T12:00:00+09:00')).toBe('11/25 기준');
  expect(formatAsOf(null)).toBeNull();
});

it('서버 등급 출처를 구분하고 예수금 명칭을 중복 표시하지 않는다', async () => {
  const assets = await mockAssets();
  const rows = holdingRows({ ...assets,
    accounts: [{ ...assets.accounts[0], kind: 'SECURITIES', label: '모의 증권계좌 (예수금)', maskedNumber: null, riskGrade: 6, gradeSource: 'PAYDAY_RULE' }],
    holdings: [
      { ...assets.holdings[0], riskGrade: 2, gradeSource: 'OFFICIAL' },
      { ...assets.holdings[1], riskGrade: 6, gradeSource: 'PAYDAY_RULE' },
    ],
  });
  expect(rows[0]).toMatchObject({ name: '모의 증권계좌 (예수금)', gradeSourceLabel: '페이데이 기준' });
  expect(rows[1].gradeSourceLabel).toBe('상품 공시');
  expect(rows[2].gradeSourceLabel).toBe('페이데이 기준');
});
