/** 개발 전용 가상 운영 콘솔. 실제 고객/API/스토리지와 연결하지 않는다. */
export type AccountGroup = 'judge' | 'presenter' | 'reserve' | 'member' | 'student';
export type Entry = {
  id: string;
  name: string;
  group: AccountGroup;
  persona: string;
  presence: 'online' | 'recent' | 'offline';
  setup: boolean;
  consent: boolean;
  devicePush: boolean;
  salary: 'ready' | 'waiting' | 'paid';
  amount: number;
  resetAllowed: boolean;
};
export type Audience = 'all' | 'real' | 'student';
export type Activity = { id: number; time: string; action: string; detail: string; count: number };
export const GROUPS: Record<AccountGroup, string> = {
  judge: '심사위원', presenter: '발표자', reserve: '예비', member: '일반 가입', student: '학생 Mock',
};
export const PRESENCE = { online: '접속 중', recent: '최근 접속', offline: '미접속' } as const;
export const SALARY = { ready: '지급 가능', waiting: '설정 대기', paid: '지급 완료' } as const;
export const formatKrw = (value: number) => new Intl.NumberFormat('ko-KR').format(value) + '원';
export const isStudent = (entry: Entry) => entry.group === 'student';
export const isReady = (entry: Entry) => entry.setup && entry.salary === 'ready';
export const isPayrollReady = (entry: Entry) => !isStudent(entry) && entry.group !== 'member' && isReady(entry);
export const isStudentReady = (entry: Entry) => isStudent(entry) && isReady(entry);
export const matchesAudience = (entry: Entry, audience: Audience) =>
  audience === 'all' || (audience === 'student' ? isStudent(entry) : !isStudent(entry));

export function initialEntries(): Entry[] {
  return [
    { id: 'EX-01', name: '심사위원 01', group: 'judge', persona: 'P01', presence: 'online', setup: true, consent: true, devicePush: true, salary: 'ready', amount: 3200000, resetAllowed: true },
    { id: 'EX-02', name: '심사위원 02', group: 'judge', persona: 'P02', presence: 'online', setup: true, consent: true, devicePush: false, salary: 'ready', amount: 2800000, resetAllowed: true },
    { id: 'EX-03', name: '심사위원 03', group: 'judge', persona: 'P03', presence: 'online', setup: false, consent: false, devicePush: false, salary: 'waiting', amount: 2600000, resetAllowed: true },
    { id: 'EX-04', name: '심사위원 04', group: 'judge', persona: 'P04', presence: 'online', setup: true, consent: false, devicePush: false, salary: 'ready', amount: 3500000, resetAllowed: true },
    { id: 'EX-05', name: '발표자', group: 'presenter', persona: 'P01', presence: 'recent', setup: true, consent: true, devicePush: true, salary: 'paid', amount: 3200000, resetAllowed: true },
    { id: 'EX-06', name: '예비 계정', group: 'reserve', persona: 'P05', presence: 'offline', setup: false, consent: false, devicePush: false, salary: 'waiting', amount: 3000000, resetAllowed: true },
    { id: 'EX-07', name: '일반 체험 01', group: 'member', persona: '미확인', presence: 'online', setup: true, consent: true, devicePush: false, salary: 'waiting', amount: 0, resetAllowed: false },
    { id: 'EX-08', name: '일반 체험 02', group: 'member', persona: '미확인', presence: 'offline', setup: false, consent: false, devicePush: false, salary: 'waiting', amount: 0, resetAllowed: false },
    ...Array.from({ length: 5 }, (_, i): Entry => ({
      id: 'MOCK-' + (i + 1).toString().padStart(2, '0'),
      name: '익명 학생 ' + (i + 1).toString().padStart(2, '0'),
      group: 'student', persona: 'Mock', presence: i === 4 ? 'recent' : 'online',
      setup: i !== 3, consent: i < 3, devicePush: false,
      salary: i === 3 ? 'waiting' : 'ready', amount: 2800000, resetAllowed: true,
    })),
  ];
}
export function payPreview(entries: Entry[], ids: readonly string[]): Entry[] {
  const selected = new Set(ids);
  return entries.map(entry => selected.has(entry.id) && isReady(entry) ? { ...entry, salary: 'paid' } : entry);
}
export function resetPreview(entries: Entry[], ids: readonly string[]): Entry[] {
  const selected = new Set(ids);
  return entries.map(entry => selected.has(entry.id) && entry.resetAllowed
    ? { ...entry, setup: false, consent: false, devicePush: false, salary: 'waiting' }
    : entry);
}
