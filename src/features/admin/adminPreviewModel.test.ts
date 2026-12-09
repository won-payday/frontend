import { describe, expect, it } from 'vitest';
import { initialEntries, isReady, isPayrollReady, matchesAudience, payPreview, resetPreview } from './adminPreviewModel';

describe('개발용 운영 콘솔의 가상 동작', () => {
  it('학생을 포함한 DB 가입자 총수와 유형을 구분한다', () => {
    const rows = initialEntries();
    expect(rows.filter(e => matchesAudience(e, 'real'))).toHaveLength(8);
    expect(rows.filter(e => matchesAudience(e, 'student'))).toHaveLength(5);
    expect(rows.filter(e => matchesAudience(e, 'all'))).toHaveLength(13);
    expect(rows.filter(e => matchesAudience(e, 'student')).every(e => e.persona === 'P01' && e.salary === 'paid')).toBe(true);
  });
  it('동일 지급 기준을 적용하고 이미 지급된 P01 학생은 제외한다', () => {
    const rows = initialEntries();
    expect(rows.filter(isPayrollReady).map(e => e.id)).toEqual(['EX-01', 'EX-02', 'EX-04']);
    const student = rows.find(e => e.group === 'student')!;
    expect(isPayrollReady(student)).toBe(false);
    expect(isPayrollReady({ ...student, setup: true, salary: 'ready' })).toBe(true);
    expect(payPreview(rows, [student.id])).toEqual(rows);
    const member = { ...rows.find(e => e.group === 'member')!, setup: true, salary: 'ready' as const };
    expect(isPayrollReady(member)).toBe(false);
    expect(payPreview([member], [member.id])).toEqual([member]);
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
  it('개인·선택·전체 가상 대상의 최초 상태를 복원하고 비대상은 보존한다', () => {
    const rows = initialEntries();
    const changed = payPreview(rows, ['EX-01', 'EX-02']).map(e => e.id === 'EX-07' ? {...e, consent: false} : e);
    const next = resetPreview(changed, ['EX-01', 'EX-07', 'STUDEMO01']);
    expect(next.find(e => e.id === 'EX-01')).toEqual(rows.find(e => e.id === 'EX-01'));
    expect(next.find(e => e.id === 'EX-07')).toEqual(rows.find(e => e.id === 'EX-07'));
    expect(next.find(e => e.id === 'EX-02')?.salary).toBe('paid');
    expect(next.find(e => e.id === 'STUDEMO01')).toEqual(rows.find(e => e.id === 'STUDEMO01'));
    expect(resetPreview(changed,rows.map(e=>e.id))).toEqual(rows);
  });
});
