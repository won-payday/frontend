import { expect, it, vi } from 'vitest';
import { findNextPayday, type Calendar } from './dashboard';
const empty = (month: string): Calendar => ({ month, entries: [], days: [] });
it('현재 달에 급여 예정이 없으면 다음 달의 서버 예정일을 사용한다', async () => {
  const load = vi.fn(async (month: string): Promise<Calendar> => month === '2026-12' ? empty(month) : ({...empty(month), entries: [{ entryId: 'salary', date: '2027-01-22', direction: 'IN', label: '급여 입금 예정', amountKrw: null, state: 'ESTIMATED', certainty: 'ESTIMATED' }]}));
  expect(await findNextPayday(load, '2026-12-25')).toBe('2027-01-22');
  expect(load.mock.calls.map(([month]) => month)).toEqual(['2026-12', '2027-01']);
});
it('조회 실패를 미설정으로 대체하지 않는다', async () => {
  await expect(findNextPayday(async () => { throw new Error('503'); }, '2026-12-07')).rejects.toThrow('503');
});
