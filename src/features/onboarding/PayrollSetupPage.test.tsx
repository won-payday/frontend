import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { OnboardingService } from '../../api/onboarding';
import { createMockOnboardingService, MOCK_SALARY_ACCOUNT, type OnboardingMockScenario } from './mockOnboardingService';
import type { PayrollLookup, SavedPayroll } from './payrollDraft';
import { PayrollSetupPage } from './PayrollSetupPage';
import { SessionContext } from '../../app/SessionContext';

function renderPage(service: OnboardingService & Partial<PayrollLookup>, publicDemo = false, fixedPayroll = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SessionContext.Provider value={{isAuthenticated: true, publicDemo, fixedPayroll, signIn: () => undefined, signOut: () => undefined}}>
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/onboarding/setup']}>
        <Routes>
          <Route path="/onboarding/setup" element={<PayrollSetupPage service={service} />} />
          <Route path="/dashboard" element={<h1>대시보드</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
    </SessionContext.Provider>,
  );
}

const mock = (scenario: OnboardingMockScenario = 'success') => createMockOnboardingService({ scenario, delayMs: 0 });
const section = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;

it('급여 정보(회사·급여일·급여/생활비 계좌·알림)를 한 화면에 보여준다', async () => {
  renderPage(mock());
  expect(await screen.findByText('우리기획')).toBeInTheDocument();
  const salary = section('급여 정보');
  expect(within(salary).getByText('매월 25일')).toBeInTheDocument();
  expect(within(salary).getAllByText('우리 급여통장 · 4821')).toHaveLength(2);
  expect(within(salary).getByRole('switch', { name: '월급 입금 알림 받기' })).toBeChecked();
});

it('카드대금·적금·증권 이체·대출 원리금은 조회 전용으로 보여주고 정기지출 합계에서 뺀다', async () => {
  renderPage(mock());
  const auto = await screen.findByRole('heading', { name: '자동 이체 혹은 상환 일정' }).then((heading) => heading.closest('section') as HTMLElement);
  expect(within(auto).getByText('우리카드 카드대금')).toBeInTheDocument();
  expect(within(auto).getByText('이번 청구액 · 12/23 결제 예정')).toBeInTheDocument();
  expect(within(auto).getByText('우리 신용대출 약정 원리금')).toBeInTheDocument();
  expect(within(auto).queryByRole('button')).not.toBeInTheDocument();

  const bills = section('매달 나가는 돈');
  expect(within(bills).getByText('2건')).toBeInTheDocument();
  // 월 합계는 화면에서 더하지 않으므로 표시하지 않는다(서버 합계 제공 전).
  expect(within(bills).queryByText('월 합계')).not.toBeInTheDocument();
});

it('생활비 정기지출을 추가하면 API-09 형식으로 저장하고 서버 응답 목록을 다시 보여준다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const save = vi.spyOn(service, 'saveExpenses');
  renderPage(service);

  await user.click(await screen.findByRole('button', { name: '＋ 정기지출 추가' }));
  const sheet = screen.getByRole('dialog', { name: '정기지출 추가' });
  await user.click(within(sheet).getByRole('button', { name: '생활비 · 기타' }));
  await user.type(within(sheet).getByRole('textbox', { name: '기타 항목 이름' }), '학원비');
  await user.type(within(sheet).getByRole('textbox', { name: '매월 나가는 금액' }), '150000');
  await user.type(within(sheet).getByRole('textbox',{name:'출금일'}),'10');
  await user.click(within(sheet).getByRole('button', { name: '저장하기' }));

  expect(save).toHaveBeenCalledWith([
    { itemType: 'LIVING_OTHER', itemName: '학원비', counterpartyLabel: null, amountKrw: 150000, dueDay: 10, paymentMethod: 'BANK', paymentAccountRef: MOCK_SALARY_ACCOUNT, purpose: 'LIVING', active: true },
  ], expect.any(String), expect.any(AbortSignal));
  expect(await screen.findByRole('button', { name: /학원비.*미입력/ })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(within(section('매달 나가는 돈')).getByText('3건')).toBeInTheDocument();
});

it("'목록에서 빼기'는 삭제가 아니라 active=false로 저장한다", async () => {
  const user = userEvent.setup();
  const service = mock();
  const save = vi.spyOn(service, 'saveExpenses');
  renderPage(service);

  await user.click(await screen.findByRole('button', { name: /도시가스/ }));
  await user.click(within(screen.getByRole('dialog', { name: '정기지출 수정' })).getByRole('button', { name: '목록에서 빼기' }));
  expect(save).toHaveBeenCalledWith([expect.objectContaining({ scheduleId: 'EXP-GAS', active: false, purpose: 'LIVING' })], expect.any(String), expect.any(AbortSignal));
  expect(await within(section('매달 나가는 돈')).findByText('1건')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /도시가스/ })).not.toBeInTheDocument();
});

it('급여 정보를 수정하면 화면에 반영하고, 완료 시 수정한 값으로 저장한다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const savePayroll = vi.spyOn(service, 'savePayroll');
  renderPage(service);

  await user.click(await screen.findByRole('button', { name: '수정' }));
  const sheet = screen.getByRole('dialog', { name: '급여 정보 수정' });
  const employer = within(sheet).getByRole('textbox', { name: '회사 이름' });
  await user.clear(employer);
  await user.type(employer, '우리페이');
  await user.selectOptions(within(sheet).getByRole('combobox', { name: '매월 급여일' }), '10');
  expect(within(sheet).queryByRole('combobox', { name: '급여일이 휴일이면' })).not.toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: '저장하기' }));
  expect(screen.getByText('우리페이')).toBeInTheDocument();
  expect(screen.getByText(/급여일은 해당 날짜가 없는 달엔 말일로, 주말·공휴일엔 직전 영업일로 조정해요/)).toBeInTheDocument();

  await user.click(screen.getByRole('switch', { name: '월급 입금 알림 받기' }));
  await user.click(screen.getByRole('button', { name: '내 대시보드 보기' }));
  expect(savePayroll).toHaveBeenCalledWith({
    employer: '우리페이', payday: 10, paydayShiftRule: 'PREVIOUS_BUSINESS_DAY', notifications: false,
    salaryAccountRef: MOCK_SALARY_ACCOUNT, livingAccountRef: MOCK_SALARY_ACCOUNT,
  }, expect.any(AbortSignal));
});

it('서버가 설정 완료(completed=true)를 확인하면 대시보드로 이동한다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const complete = vi.spyOn(service, 'complete');
  renderPage(service);
  const finish = await screen.findByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(complete).toHaveBeenCalledTimes(1);
});

it('completed=false면 대시보드로 가지 않고 안내한다', async () => {
  const user = userEvent.setup();
  renderPage(mock('incomplete'));
  const finish = await screen.findByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(await screen.findByRole('alert')).toHaveTextContent('아직 최초 설정이 끝나지 않았어요');
  expect(screen.queryByRole('heading', { name: '대시보드' })).not.toBeInTheDocument();
});

it('급여 정보 저장에 실패하면 완료 요청을 보내지 않고 실패를 알린다', async () => {
  const user = userEvent.setup();
  const service = mock('save-failed');
  const complete = vi.spyOn(service, 'complete');
  renderPage(service);
  const finish = await screen.findByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(await screen.findByRole('alert')).toHaveTextContent('급여 정보를 저장하지 못했어요');
  expect(complete).not.toHaveBeenCalled();
});

it('미리 채운 급여 정보가 없으면 저장하지 않고 입력 시트를 연다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const assets = await service.getAssets();
  vi.spyOn(service, 'getAssets').mockResolvedValue({ ...assets, payrollRecommendation: null });
  const savePayroll = vi.spyOn(service, 'savePayroll');
  renderPage(service);

  expect(await screen.findAllByText('입력해 주세요')).toHaveLength(2);
  await user.click(screen.getByRole('button', { name: '내 대시보드 보기' }));
  expect(screen.getByRole('dialog', { name: '급여 정보 수정' })).toBeInTheDocument();
  expect(savePayroll).not.toHaveBeenCalled();
});

it('완료 응답이 끊기면 급여를 다시 저장하지 않고 같은 키로 완료를 재시도한다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const save = vi.spyOn(service, 'savePayroll');
  const complete = vi.spyOn(service, 'complete').mockRejectedValueOnce(new Error('연결이 끊겼어요.'));
  renderPage(service);
  const finish = await screen.findByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(await screen.findByRole('alert')).toHaveTextContent('연결이 끊겼어요.');
  await user.click(finish);
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledTimes(1);
  expect(complete.mock.calls.map(([key]) => key)).toEqual([expect.any(String), complete.mock.calls[0][0]]);
});

it('추천 계좌 ID를 목록에서 찾아 표시하고 추천되지 않은 회사명만 입력 대기로 둔다', async () => {
  const service = mock();
  const assets = await service.getAssets();
  const account = { ...assets.accounts[0], isSalaryAccount: false, isLivingAccount: false };
  vi.spyOn(service, 'getAssets').mockResolvedValue({
    ...assets,
    accounts: [{ ...account, accountRef: 'first', label: '다른 계좌' }, account],
    payrollRecommendation: { salaryAccountRef: account.accountRef, employer: null, payday: 7, sampleCount: 3 },
  });
  renderPage(service);
  const salary = await screen.findByRole('region', { name: '급여 정보' });
  expect(within(salary).getByText('입력해 주세요')).toBeInTheDocument();
  expect(within(salary).getByText('매월 7일')).toBeInTheDocument();
  expect(within(salary).getAllByText('우리 급여통장 · 4821')).toHaveLength(2);
});

const existingPayroll: SavedPayroll = {
  employer: '기존 회사', payday: 10, paydayShiftRule: 'PREVIOUS_BUSINESS_DAY', notifications: false,
  salaryAccountRef: MOCK_SALARY_ACCOUNT, livingAccountRef: MOCK_SALARY_ACCOUNT,
};

it('기존 설정은 추천 회사와 급여일 대신 저장값을 복원하고 알림 OFF를 유지한다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: existingPayroll });
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service);
  const salary = await screen.findByRole('region', { name: '급여 정보' });
  expect(within(salary).getByText('기존 회사')).toBeInTheDocument();
  expect(within(salary).getByText('매월 10일')).toBeInTheDocument();
  expect(within(salary).queryByText('매월 25일')).not.toBeInTheDocument();
  expect(within(salary).getByRole('switch')).not.toBeChecked();
  const finish = screen.getByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledWith(existingPayroll, expect.any(AbortSignal));
});

it('유효하지 않은 기존 계좌는 추천으로 대체하지 않고 직접 재선택해야 저장된다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: { ...existingPayroll, livingAccountRef: 'REMOVED-ACCOUNT' } });
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service);
  expect(await screen.findByText('급여·생활비 계좌를 다시 선택해 주세요.')).toBeInTheDocument();
  const finish = screen.getByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(save).not.toHaveBeenCalled();
  const sheet = screen.getByRole('dialog', { name: '급여 정보 수정' });
  const account = within(sheet).getByRole('combobox', { name: '생활비를 쓰는 계좌' });
  expect(account).toHaveValue('');
  expect(within(sheet).getByRole('button', { name: '저장하기' })).toBeDisabled();
  await user.selectOptions(account, MOCK_SALARY_ACCOUNT);
  await user.click(within(sheet).getByRole('button', { name: '저장하기' }));
  await user.click(finish);
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledWith(existingPayroll, expect.any(AbortSignal));
});

it('조회 실패는 신규 고객으로 간주하지 않고 재시도 성공 전까지 저장을 막는다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: existingPayroll });
  vi.spyOn(service, 'loadSavedPayroll').mockRejectedValueOnce(new Error('기존 설정 조회 실패'));
  const save = vi.spyOn(service, 'savePayroll');
  const complete = vi.spyOn(service, 'complete');
  renderPage(service);
  const finish = screen.getByRole('button', { name: '내 대시보드 보기' });
  expect(finish).toBeDisabled();
  expect(await screen.findByRole('alert')).toHaveTextContent('기존 설정 조회 실패');
  await user.click(finish);
  expect(save).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
  expect(screen.queryByRole('region', { name: '급여 정보' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '다시 불러오기' }));
  expect(await screen.findByText('기존 회사')).toBeInTheDocument();
  expect(screen.getByRole('switch')).not.toBeChecked();
  await waitFor(() => expect(finish).toBeEnabled());
});

it('조회 포트가 없는 실제 연동 대기 상태는 저장을 차단하고 Mock으로 전환하지 않는다', async () => {
  const mockService = mock();
  const service = { ...mockService, loadSavedPayroll: undefined };
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service);
  expect(await screen.findByRole('alert')).toHaveTextContent('기존 급여 설정 조회를 아직 사용할 수 없어요.');
  expect(screen.getByRole('button', { name: '내 대시보드 보기' })).toBeDisabled();
  expect(screen.queryByRole('region', { name: '급여 정보' })).not.toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

it('기존 회사명 원문을 복원할 수 없으면 추천 회사명으로 자동 저장하지 않는다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: { ...existingPayroll, employer: null } });
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service);
  const salary = await screen.findByRole('region', { name: '급여 정보' });
  expect(within(salary).getByText('입력해 주세요')).toBeInTheDocument();
  expect(within(salary).queryByText('우리기획')).not.toBeInTheDocument();
  const finish = screen.getByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(save).not.toHaveBeenCalled();
  const sheet = screen.getByRole('dialog', { name: '급여 정보 수정' });
  await user.type(within(sheet).getByRole('textbox', { name: '회사 이름' }), '직접 확인한 회사');
  await user.click(within(sheet).getByRole('button', { name: '저장하기' }));
  await user.click(finish);
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledWith({ ...existingPayroll, employer: '직접 확인한 회사' }, expect.any(AbortSignal));
});

it('미확인 기존 알림은 직접 선택하기 전 저장하지 않는다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: { ...existingPayroll, notifications: null } });
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service);
  await screen.findByText(/기존 알림 설정을 확인할 수 없어요/);
  const finish = screen.getByRole('button', { name: '내 대시보드 보기' });
  await waitFor(() => expect(finish).toBeEnabled());
  await user.click(finish);
  expect(save).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: /^받지 않기$/ }));
  await user.click(finish);
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledWith(existingPayroll, expect.any(AbortSignal));
});


it('기존 급여 보정 규칙이 미확인이면 직접 확인하기 전 저장하지 않는다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: { ...existingPayroll, paydayShiftRule: null } });
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service);
  await screen.findByText(/현재 급여일 보정 규칙/);
  await user.click(screen.getByRole('button', { name: '내 대시보드 보기' }));
  expect(save).not.toHaveBeenCalled();
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByRole('button', { name: '저장하기' })).toBeDisabled();
  await user.click(within(dialog).getByRole('checkbox', { name: /직전 영업일/ }));
  await user.click(within(dialog).getByRole('button', { name: '저장하기' }));
  await user.click(screen.getByRole('button', { name: '내 대시보드 보기' }));
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
});


it('정기지출 저장 응답 유실 후 기존 내용과 키로만 다시 확인한다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const save = vi.spyOn(service, 'saveExpenses').mockRejectedValueOnce(new Error('응답 유실'));
  renderPage(service);
  await user.click(await screen.findByRole('button', { name: /도시가스/ }));
  await user.click(within(screen.getByRole('dialog', { name: '정기지출 수정' })).getByRole('button', { name: '목록에서 빼기' }));
  const recovery = await screen.findByRole('dialog', { name: '정기지출 저장 확인' });
  expect(within(recovery).queryByRole('textbox')).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(recovery).toBeInTheDocument();
  await user.click(within(recovery).getByRole('button', { name: '같은 저장 요청 다시 확인' }));
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[0].slice(0, 2)).toEqual(save.mock.calls[1].slice(0, 2));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});


it('정기지출 처리 예정일과 확실성을 서버 값대로 구분한다', async () => {
  const service = mock();
  const original = await service.getExpenses();
  vi.spyOn(service, 'getExpenses').mockResolvedValue({
    ...original,
    schedules: original.schedules.map(expense => ({ ...expense, expectedProcessingDate: null, certainty: 'UNKNOWN' as const })),
    institutionSchedules: original.institutionSchedules.map(expense => ({ ...expense, expectedProcessingDate: '2026-12-23', certainty: 'ESTIMATED' as const })),
  });
  renderPage(service);
  const bills = await screen.findByRole('heading', { name: '매달 나가는 돈' });
  expect(within(bills.closest('section')!).getAllByText('처리 예정일 미확인 · 미확인').length).toBeGreaterThan(0);
  expect(within(section('자동 이체 혹은 상환 일정')).getAllByText('처리 예정일 12/23 · 추정').length).toBeGreaterThan(0);
});

it('알림 미확인 상태에서 선택한 뒤 다시 꺼도 이용 안내는 유지한다', async () => {
  const user = userEvent.setup();
  renderPage(createMockOnboardingService({ delayMs: 0, savedPayroll: { ...existingPayroll, notifications: null } }));
  await screen.findByText(/기존 알림 설정을 확인할 수 없어요/);
  const toggle = screen.getByRole('switch', { name: '월급 입금 알림 받기' });
  await waitFor(() => expect(toggle).toBeEnabled());
  await user.click(screen.getByRole('button', { name: /^받기$/ }));
  expect(toggle).toBeChecked();
  expect(screen.getByText(/알림을 끄더라도 월급 배분은 이용할 수 있어요/)).toBeInTheDocument();
  await user.click(toggle);
  expect(toggle).not.toBeChecked();
  expect(screen.getByText(/알림을 끄더라도 월급 배분은 이용할 수 있어요/)).toBeInTheDocument();
  expect(screen.queryByText(/기존 알림 설정을 확인할 수 없어요/)).not.toBeInTheDocument();
});


it('공개 체험에서 급여 정보만 조회 전용이며 정기지출 추가·수정·제외를 체험한다', async () => {
  const service = mock();
  const save = vi.spyOn(service, 'saveExpenses');
  const user = userEvent.setup();
  renderPage(service, true);
  const salary = await screen.findByRole('region', { name: '급여 정보' });
  const bills = await screen.findByRole('region', { name: '매달 나가는 돈' });
  expect(within(salary).getByText('조회 전용')).toBeInTheDocument();
  expect(within(salary).queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
  expect(within(bills).queryByText('조회 전용')).not.toBeInTheDocument();
  expect(within(bills).getByRole('note')).toHaveTextContent('1만 원 단위');
  expect(within(bills).getByText('2건')).toBeInTheDocument();
  await user.click(within(bills).getByRole('button', {name:'＋ 정기지출 추가'}));
  let sheet=screen.getByRole('dialog',{name:'정기지출 추가'});
  await user.click(within(sheet).getByRole('button',{name:'관리비'}));
  expect(within(sheet).getByRole('button',{name:'관리비'})).toHaveAttribute('aria-pressed','true');
  await user.type(within(sheet).getByRole('textbox',{name:'매월 나가는 금액'}),'155000');
  const day=within(sheet).getByRole('textbox',{name:'출금일'});
  await user.type(day,'10');
  expect(day).toHaveAttribute('aria-invalid','true');
  expect(within(sheet).getByText('체험 가능 날짜: 1~7일, 11~31일')).toBeInTheDocument();
  await user.clear(day);
  await user.type(day,'15');
  expect(day).toHaveAttribute('aria-invalid','false');
  expect(within(sheet).getByRole('button',{name:'저장하기'})).toBeDisabled();
  const amount=within(sheet).getByRole('textbox',{name:'매월 나가는 금액'});
  await user.clear(amount);await user.type(amount,'150000');
  await user.click(within(sheet).getByRole('button',{name:'저장하기'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(within(bills).getByText('3건')).toBeInTheDocument();
  await user.click(within(bills).getByRole('button',{name:/관리비/}));
  sheet=screen.getByRole('dialog',{name:'정기지출 수정'});
  const edit=within(sheet).getByRole('textbox',{name:'매월 나가는 금액'});
  await user.clear(edit);await user.type(edit,'200000');
  await user.click(within(sheet).getByRole('button',{name:'저장하기'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(within(bills).getByRole('button',{name:/관리비/})).toHaveTextContent('200,000원');
  await user.click(within(bills).getByRole('button',{name:/관리비/}));
  await user.click(within(screen.getByRole('dialog',{name:'정기지출 수정'})).getByRole('button',{name:'목록에서 빼기'}));
  await waitFor(()=>expect(within(bills).getByText('2건')).toBeInTheDocument());
  expect(save).toHaveBeenCalledTimes(3);
  expect(save.mock.calls[2][0][0].active).toBe(false);
  const toggle=within(salary).getByRole('switch',{name:'월급 입금 알림 받기'});
  await waitFor(()=>expect(toggle).toBeEnabled());
  await user.click(toggle);expect(toggle).not.toBeChecked();
  await user.click(screen.getByRole('button',{name:'내 대시보드 보기'}));
  expect(await screen.findByRole('heading',{name:'대시보드'})).toBeInTheDocument();
});

it('실제 발표 QR 계정은 급여 정보가 조회 전용이고 알림과 정기지출은 직접 선택할 수 있다', async () => {
  const user = userEvent.setup();
  const service = createMockOnboardingService({ delayMs: 0, savedPayroll: {
    ...existingPayroll, employer: '모의회사 P01', notifications: null,
  } });
  const save = vi.spyOn(service, 'savePayroll');
  renderPage(service, false, true);
  const salary = await screen.findByRole('region', { name: '급여 정보' });
  expect(within(salary).getByText('조회 전용')).toBeInTheDocument();
  expect(within(salary).queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
  expect(within(salary).getByText('모의회사 P01')).toBeInTheDocument();
  expect(within(salary).getAllByText('우리 급여통장 · 4821')).toHaveLength(2);
  expect(screen.getByRole('button', { name: '＋ 정기지출 추가' })).toBeEnabled();
  await user.click(within(salary).getByRole('button', { name: '받기' }));
  await user.click(screen.getByRole('button', { name: '내 대시보드 보기' }));
  expect(await screen.findByRole('heading', { name: '대시보드' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledWith({ ...existingPayroll, employer: '모의회사 P01', notifications: true }, expect.any(AbortSignal));
});
