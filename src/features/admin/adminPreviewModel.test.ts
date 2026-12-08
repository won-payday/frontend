import { describe, expect, it } from 'vitest';
import { initialEntries, isReady, isPayrollReady, isStudentReady, matchesAudience, payPreview, resetPreview } from './adminPreviewModel';

describe('개발용 운영 콘솔의 가상 동작', () => {
  it('DB 계정과 익명 Mock을 분리한다', () => {
    const rows = initialEntries();
    expect(rows.filter(e => matchesAudience(e, 'real'))).toHaveLength(8);
    expect(rows.filter(e => matchesAudience(e, 'student'))).toHaveLength(5);
  });
  it('승인 고객 월급 지급과 학생 체험의 준비 대상을 분리한다', () => {
    const rows = initialEntries();
    expect(rows.filter(isPayrollReady).map(e => e.id)).toEqual(['EX-01', 'EX-02', 'EX-04']);
    expect(rows.filter(isStudentReady).map(e => e.id)).toEqual(['MOCK-01', 'MOCK-02', 'MOCK-03', 'MOCK-05']);
    const member = { ...rows.find(e => e.group === 'member')!, setup: true, salary: 'ready' as const };
    expect(isPayrollReady(member)).toBe(false);
    expect(isStudentReady(member)).toBe(false);
  });
  it('동의 OFF와 지급 가능 여부를 분리하며 중복 지급과 대기 고객을 차단한다', () => {
    const rows = initialEntries();
    const paid = payPreview(rows, ['EX-01', 'EX-03', 'EX-04', 'missing']);
    expect(paid.find(e => e.id === 'EX-04')?.salary).toBe('paid');
    expect(paid.find(e => e.id === 'EX-04')?.consent).toBe(false);
    expect(paid.find(e => e.id === 'EX-03')?.salary).toBe('waiting');
    expect(isReady(paid.find(e => e.id === 'EX-01')!)).toBe(false);
    expect(payPreview(paid, ['EX-01'])).toEqual(paid);
  });
  it('허용된 가상 대상만 최초 설정 전 상태로 돌린다', () => {
    const rows = initialEntries();
    const next = resetPreview(rows, ['EX-01', 'EX-07', 'MOCK-01']);
    expect(next.find(e => e.id === 'EX-01')).toMatchObject({ setup: false, consent: false, devicePush: false, salary: 'waiting' });
    expect(next.find(e => e.id === 'EX-07')).toEqual(rows.find(e => e.id === 'EX-07'));
    expect(next.find(e => e.id === 'EX-02')).toEqual(rows.find(e => e.id === 'EX-02'));
    expect(next.find(e => e.id === 'MOCK-01')?.salary).toBe('waiting');
  });
});
