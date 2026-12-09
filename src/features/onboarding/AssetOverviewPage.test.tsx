import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { OnboardingApiError, type OnboardingService } from '../../api/onboarding';
import { AssetOverviewPage } from './AssetOverviewPage';
import { createMockOnboardingService, type OnboardingMockScenario } from './mockOnboardingService';

function renderPage(service: OnboardingService) {
  return renderPageWithClient(service).view;
}

function RecoveryPage({ title }: { title: string }) {
  const location = useLocation();
  return <><h1>{title}</h1><p>{JSON.stringify(location.state?.consentIds ?? null)}</p></>;
}

function renderPageWithClient(service: OnboardingService) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: '/onboarding', state: { syncId: 'old-sync', consentIds: ['bank', 'card', 'sec'] } }]}>
        <Routes>
          <Route path="/onboarding" element={<AssetOverviewPage service={service} />} />
          <Route path="/onboarding/setup" element={<h1>급여와 정기지출 화면</h1>} />
          <Route path="/payday/connect" element={<RecoveryPage title="기관 연결 화면" />} />
          <Route path="/payday/consent" element={<RecoveryPage title="동의 화면" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { view, client };
}

const mock = (scenario: OnboardingMockScenario = 'success') => createMockOnboardingService({ scenario, delayMs: 0 });

it('서버가 준 자산 구성 금액·비중과 순금융자산을 보여주고, 대출 잔액을 따로 표시한다', async () => {
  renderPage(mock());
  expect(await screen.findByRole('img', { name: /순금융자산 50,000원/ })).toBeInTheDocument();
  const legend = within(document.querySelector('.ob-legend') as HTMLElement).getByText('대출 잔액').closest('.ob-legend-row') as HTMLElement;
  expect(within(legend).getByText('4,500,000원')).toBeInTheDocument();
  expect(within(legend).getByText('49.7%')).toBeInTheDocument();
  expect(screen.getByText('급여통장·예수금')).toBeInTheDocument();
});

it('상세 보유 상품과 상품 등급 기준표를 각각 펼친다', async () => {
  const user = userEvent.setup();
  renderPage(mock());
  const holdings = (await screen.findByText('상세 보유 상품 보기')).closest('details') as HTMLDetailsElement;
  const grades = screen.getByText('상품 등급 기준표').closest('details') as HTMLDetailsElement;

  await user.click(screen.getByText('상세 보유 상품 보기'));
  expect(holdings.open).toBe(true);
  expect(grades.open).toBe(false);
  expect(within(holdings).getByText('위험등급 대상 외 · 대출')).toBeInTheDocument();

  await user.click(screen.getByText('상품 등급 기준표'));
  expect(grades.open).toBe(true);
  expect(within(grades).getByRole('table', { name: '상품별 위험등급 기준' })).toBeInTheDocument();
});

it('투자 위치는 막대로만 보여주고 점수 숫자는 노출하지 않는다', async () => {
  renderPage(mock());
  expect(await screen.findByRole('img', { name: /현재 보유 구성 위치/ })).toBeInTheDocument();
  expect(screen.getByText(/11\/25 기준/)).toBeInTheDocument();
  expect(screen.queryByText(/2\.07/)).not.toBeInTheDocument();
});

it('구성 지표가 아직 없으면 위치 막대 대신 확인 중이라고 안내한다', async () => {
  renderPage(mock('score-pending'));
  expect(await screen.findByText(/구성 지표 확인 중/)).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /현재 보유 구성 위치/ })).not.toBeInTheDocument();
});

it('조회하지 못한 금액은 0원이 아니라 확인 필요로 표시한다', async () => {
  renderPage(mock('partial'));
  expect(await screen.findByText(/일부 금융정보를 불러오지 못했어요/)).toBeInTheDocument();
  const investment = within(document.querySelector('.ob-legend') as HTMLElement).getByText('투자').closest('.ob-legend-row') as HTMLElement;
  expect(within(investment).getByText('확인 필요')).toBeInTheDocument();
  expect(within(investment).queryByText('0원')).not.toBeInTheDocument();
});

it('자산 조회에 실패하면 다시 불러오기를 안내하고 다음 단계로 가지 않는다', async () => {
  renderPage(mock('assets-failed'));
  expect(await screen.findByRole('alert')).toHaveTextContent('자산 정보를 불러오지 못했어요');
  expect(screen.getByRole('button', { name: '다시 불러오기' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '급여와 정기지출 설정하기' })).toBeDisabled();
});

it.each(['SETUP_INCOMPLETE', 'SYNC_CONFLICT'])('정기지출 조회 %s 오류는 기존 동의 ID로 기관 연결을 다시 안내한다', async (code) => {
  const user = userEvent.setup();
  const service = mock();
  vi.spyOn(service, 'getExpenses').mockRejectedValue(new OnboardingApiError('조회 실패', code));
  renderPage(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());
  await user.click(next);
  await user.click(await screen.findByRole('button', { name: '기관 연결로 이동' }));
  expect(await screen.findByRole('heading', { name: '기관 연결 화면' })).toBeInTheDocument();
  expect(screen.getByText('["bank","card","sec"]')).toBeInTheDocument();
});

it('정기지출 조회 동의 만료는 동의 화면으로 안내한다', async () => {
  const user = userEvent.setup();
  const service = mock();
  vi.spyOn(service, 'getExpenses').mockRejectedValue(new OnboardingApiError('동의 만료', 'CONSENT_REQUIRED'));
  renderPage(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());
  await user.click(next);
  await user.click(await screen.findByRole('button', { name: '동의 화면으로 이동' }));
  expect(await screen.findByRole('heading', { name: '동의 화면' })).toBeInTheDocument();
});

it('정기지출 조회 일시 오류는 현재 화면에서 다시 시도한다', async () => {
  const user = userEvent.setup();
  const service = mock('no-question');
  const getExpenses = vi.spyOn(service, 'getExpenses').mockRejectedValueOnce(new Error('통신 오류'));
  renderPage(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());
  await user.click(next);
  await user.click(await screen.findByRole('button', { name: '다시 시도' }));
  expect(await screen.findByRole('heading', { name: '급여와 정기지출 화면' })).toBeInTheDocument();
  expect(getExpenses).toHaveBeenCalledTimes(2);
});

it('용도를 확인할 거래를 하단 시트로 묻고, 고른 용도를 저장한 뒤 다음 화면으로 간다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  renderPage(service);

  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  const sheet = await screen.findByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' });
  expect(within(sheet).getByText('출금 30,000원')).toBeInTheDocument();
  expect(within(sheet).getByText('우리 급여통장 · 4821')).toBeInTheDocument();
  expect(within(sheet).getByText('이서진')).toBeInTheDocument();
  expect(within(sheet).getByText('매월 12일 · 반복')).toBeInTheDocument();

  await user.click(within(sheet).getByRole('button', { name: '생활비로 보냈어요' }));
  expect(classify).toHaveBeenCalledWith('P01-TX-1112', 'FIXED_LIVING', expect.any(AbortSignal));
  expect(await screen.findByRole('heading', { name: '급여와 정기지출 화면' })).toBeInTheDocument();
});

it("'잘 모르겠어요'는 UNKNOWN으로 저장해 거래는 남기고 분석에서만 빼도록 한다", async () => {
  const user = userEvent.setup();
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  renderPage(service);

  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  await user.click(await screen.findByRole('button', { name: /잘 모르겠어요 \(분석에서 제외\)/ }));
  expect(classify).toHaveBeenCalledWith('P01-TX-1112', 'UNKNOWN', expect.any(AbortSignal));
});

it('건너뛰면 UNKNOWN으로 저장한 뒤 다음 화면으로 간다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  renderPage(service);

  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  await user.click(await screen.findByRole('button', { name: '건너뛰기' }));
  expect(classify).toHaveBeenCalledWith('P01-TX-1112', 'UNKNOWN', expect.any(AbortSignal));
  expect(await screen.findByRole('heading', { name: '급여와 정기지출 화면' })).toBeInTheDocument();
});

it('확인할 거래가 없으면 바로 다음 화면으로 간다', async () => {
  const user = userEvent.setup();
  renderPage(mock('no-question'));
  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  expect(await screen.findByRole('heading', { name: '급여와 정기지출 화면' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('자산을 다시 불러오다 실패하면 이전 자산이 남아 있어도 다음 단계로 넘어가지 못한다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const realGetAssets = service.getAssets.bind(service);
  let fail = false;
  vi.spyOn(service, 'getAssets').mockImplementation(async (...args) => {
    if (fail) throw new OnboardingApiError('자산을 확인하는 동안 금융정보가 바뀌었어요.', 'SYNC_CONFLICT');
    return realGetAssets(...args);
  });
  const { client } = renderPageWithClient(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());

  fail = true;
  await act(async () => { await client.refetchQueries(); });
  expect(await screen.findByRole('button', { name: '기관 연결로 이동' })).toBeInTheDocument();
  expect(next).toBeDisabled();
  await user.click(next);
  expect(screen.queryByRole('heading', { name: '급여와 정기지출 화면' })).not.toBeInTheDocument();
});

it('정기지출을 불러오는 사이 자산 재조회가 실패하면 설정 화면으로 이동하지 않는다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const realGetAssets = service.getAssets.bind(service);
  const realGetExpenses = service.getExpenses.bind(service);
  let fail = false;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  vi.spyOn(service, 'getAssets').mockImplementation(async (...args) => {
    if (fail) throw new OnboardingApiError('자산을 확인하는 동안 금융정보가 바뀌었어요.', 'SYNC_CONFLICT');
    return realGetAssets(...args);
  });
  // 정기지출 조회가 끝나는 시점을 기록해 두고, 처리가 다 끝난 뒤에 이동 여부를 확인한다.
  let expensesDone: Promise<unknown> = Promise.resolve();
  vi.spyOn(service, 'getExpenses').mockImplementation((...args) => {
    const done = (async () => {
      await gate;
      const result = await realGetExpenses(...args);
      return { ...result, needsClassification: [] };
    })();
    expensesDone = done;
    return done;
  });
  const { client } = renderPageWithClient(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());

  await user.click(next);
  fail = true;
  await act(async () => { await client.refetchQueries({ queryKey: ['onboarding', 'assets'] }); });
  await act(async () => { release(); await expensesDone; });
  // '불러오는 중…'이 원래 문구로 돌아오면 startSetup 처리가 끝난 것이다.
  await vi.waitFor(() => expect(next).toHaveTextContent('급여와 정기지출 설정하기'));

  expect(screen.getByRole('button', { name: '기관 연결로 이동' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '급여와 정기지출 화면' })).not.toBeInTheDocument();
});

it('건너뛰기 저장 실패 시 질문을 유지하고 다시 저장할 수 있다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction').mockRejectedValueOnce(new Error('저장 실패'));
  renderPage(service);
  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  await user.click(await screen.findByRole('button', { name: '건너뛰기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('저장 실패');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '급여와 정기지출 화면' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '건너뛰기' }));
  expect(classify).toHaveBeenCalledTimes(2);
  expect(await screen.findByRole('heading', { name: '급여와 정기지출 화면' })).toBeInTheDocument();
});

it('질문창 바깥 클릭이나 ESC는 거래 용도를 저장하거나 질문을 넘기지 않는다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  renderPage(service);
  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  const sheet = await screen.findByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' });
  await user.keyboard('{Escape}');
  fireEvent.click(sheet.parentElement!);
  expect(classify).not.toHaveBeenCalled();
  expect(sheet).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '급여와 정기지출 화면' })).not.toBeInTheDocument();
});


it('실제 거래 ID가 Mock과 같아도 서버가 주지 않은 상세와 분류 후보를 표시하지 않는다', async () => {
  const user = userEvent.setup();
  const service = mock();
  const expenses = await service.getExpenses();
  vi.spyOn(service, 'getExpenses').mockResolvedValue({ ...expenses, needsClassification: [{ transactionId: 'P01-TX-1112', label: '서버 거래명', date: '2026-12-01', amountKrw: 12345 }] });
  renderPage(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());
  await user.click(next);
  const sheet = await screen.findByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' });
  expect(within(sheet).getByText('서버 거래명')).toBeInTheDocument();
  expect(within(sheet).getByText('2026.12.01')).toBeInTheDocument();
  expect(within(sheet).getByText('출금 12,345원')).toBeInTheDocument();
  expect(within(sheet).queryByText('우리 급여통장 · 4821')).not.toBeInTheDocument();
  expect(within(sheet).queryByText('이서진')).not.toBeInTheDocument();
  expect(within(sheet).queryByText(/매월/)).not.toBeInTheDocument();
  expect(within(sheet).queryByRole('button', { name: '생활비로 보냈어요' })).not.toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: /잘 모르겠어요/ })).toBeInTheDocument();
});

async function openSheetWith(service: OnboardingService, item: Record<string, unknown>) {
  const user = userEvent.setup();
  const expenses = await service.getExpenses();
  vi.spyOn(service, 'getExpenses').mockResolvedValue({ ...expenses, needsClassification: [{ transactionId: 'TX-AUTO', label: '자동 거래', date: '2026-12-01', amountKrw: 50000, ...item }] });
  renderPage(service);
  const next = await screen.findByRole('button', { name: '급여와 정기지출 설정하기' });
  await vi.waitFor(() => expect(next).toBeEnabled());
  await user.click(next);
  return user;
}

it('preselectsSuggestedCategory: 서버 추정값을 미리 선택하고 안내 문구를 보여준다', async () => {
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  const user = await openSheetWith(service, { candidateCategories: ['FIXED_LIVING', 'FIXED_DEBT'], suggested: 'FIXED_DEBT' });
  const sheet = await screen.findByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' });
  expect(within(sheet).getByText('자동으로 분류했어요. 맞는지 확인해 주세요.')).toBeInTheDocument();
  const debt = within(sheet).getByRole('button', { name: /대출을 갚았어요/ });
  expect(debt).toHaveAttribute('aria-pressed', 'true');
  expect(within(sheet).getByRole('button', { name: '생활비로 보냈어요' })).toHaveAttribute('aria-pressed', 'false');
  expect(classify).not.toHaveBeenCalled();
  await user.click(within(sheet).getByRole('button', { name: '이대로 확인' }));
  expect(classify).toHaveBeenCalledWith('TX-AUTO', 'FIXED_DEBT', expect.any(AbortSignal));
});

// 서버는 추정값이 반복 여부로 고른 선택지에 없으면 맨 앞에 넣어 내려준다(예: 금액이 회차마다 다른 대출 상환 후보).
it.each([
  ['FIXED_DEBT', /대출을 갚았어요/],
  ['FIXED_SAVING_INVESTMENT', /저축·투자한 돈이에요/],
  ['FIXED_LIVING', /생활비로 보냈어요/],
])('suggestedFirstInOneOffChoices: 일회성 선택지 맨 앞에 온 추정값 %s도 이름을 보여주고 미리 선택한다', async (category, label) => {
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  const user = await openSheetWith(service, { candidateCategories: [category, 'VARIABLE_INCLUDED', 'VARIABLE_EXCLUDED', 'TRANSFER_DUPLICATE'], suggested: category });
  const sheet = await screen.findByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' });
  const choiceButtons = within(sheet).getAllByRole('button').filter((button) => button.hasAttribute('aria-pressed'));
  expect(choiceButtons).toHaveLength(5);
  expect(choiceButtons[0]).toHaveAccessibleName(label);
  expect(choiceButtons[0]).toHaveAttribute('aria-pressed', 'true');
  expect(within(sheet).getByRole('button', { name: '평소 생활비예요' })).toHaveAttribute('aria-pressed', 'false');
  await user.click(within(sheet).getByRole('button', { name: '이대로 확인' }));
  expect(classify).toHaveBeenCalledWith('TX-AUTO', category, expect.any(AbortSignal));
});

it('추정값이 없으면 안내 문구 없이 기존처럼 고른 즉시 저장한다', async () => {
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  const user = await openSheetWith(service, { candidateCategories: ['FIXED_LIVING'], suggested: null });
  const sheet = await screen.findByRole('dialog', { name: '이 돈은 어디에 쓰셨나요?' });
  expect(within(sheet).queryByText('자동으로 분류했어요. 맞는지 확인해 주세요.')).not.toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: '생활비로 보냈어요' }));
  expect(classify).toHaveBeenCalledWith('TX-AUTO', 'FIXED_LIVING', expect.any(AbortSignal));
});

it('incomeRowShowsSalaryQuestion: 월급 후보 입금은 월급 질문과 세 선택지를 보여준다', async () => {
  const service = mock();
  await openSheetWith(service, { candidateCategories: ['SALARY', 'OTHER_INCOME'], suggested: null });
  const sheet = await screen.findByRole('dialog', { name: '이 입금이 월급 맞나요?' });
  expect(within(sheet).getByText('입금 50,000원')).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: '월급이에요' })).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: '월급이 아니에요' })).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: /잘 모르겠어요/ })).toBeInTheDocument();
  expect(within(sheet).queryByRole('button', { name: '생활비로 보냈어요' })).not.toBeInTheDocument();
});

it.each([
  ['월급이에요', 'SALARY'],
  ['월급이 아니에요', 'OTHER_INCOME'],
  ['잘 모르겠어요', 'UNKNOWN'],
])("salaryAnswerSendsSalaryCategory: '%s'는 %s로 저장한다", async (label, category) => {
  const service = mock();
  const classify = vi.spyOn(service, 'classifyTransaction');
  const user = await openSheetWith(service, { candidateCategories: ['SALARY', 'OTHER_INCOME'], suggested: null });
  const sheet = await screen.findByRole('dialog', { name: '이 입금이 월급 맞나요?' });
  await user.click(within(sheet).getByRole('button', { name: new RegExp(label) }));
  expect(classify).toHaveBeenCalledWith('TX-AUTO', category, expect.any(AbortSignal));
});

it('월급 후보 입금(추정 SALARY)은 월급을 미리 선택해 보여주고 이대로 확인하면 SALARY로 저장한다', async () => {
  const user = userEvent.setup();
  const service = mock('salary-question');
  const classify = vi.spyOn(service, 'classifyTransaction');
  renderPage(service);
  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  const sheet = await screen.findByRole('dialog', { name: '이 입금이 월급 맞나요?' });
  expect(within(sheet).getByText('입금 3,200,000원')).toBeInTheDocument();
  expect(within(sheet).getByText('자동으로 분류했어요. 맞는지 확인해 주세요.')).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: '월급이에요' })).toHaveAttribute('aria-pressed', 'true');
  expect(within(sheet).getByRole('button', { name: '월급이 아니에요' })).toHaveAttribute('aria-pressed', 'false');
  await user.click(within(sheet).getByRole('button', { name: '이대로 확인' }));
  expect(classify).toHaveBeenCalledWith('P01-TX-SALARY', 'SALARY', expect.any(AbortSignal));
  expect(await screen.findByRole('heading', { name: '급여와 정기지출 화면' })).toBeInTheDocument();
});

it.each([
  ['CONSENT_REQUIRED', '동의 화면으로 이동', '동의 화면'],
  ['SYNC_CONFLICT', '기관 연결로 이동', '기관 연결 화면'],
  ['SETUP_INCOMPLETE', '기관 연결로 이동', '기관 연결 화면'],
])('거래 분류 중 %s 발생 시 질문을 종료하고 복구 경로를 안내한다', async (code, button, heading) => {
  const user = userEvent.setup();
  const service = mock();
  vi.spyOn(service, 'classifyTransaction').mockRejectedValue(new OnboardingApiError('저장 실패', code));
  renderPage(service);
  await user.click(await screen.findByRole('button', { name: '급여와 정기지출 설정하기' }));
  await user.click(await screen.findByRole('button', { name: '건너뛰기' }));
  const recovery = await screen.findByRole('button', { name: button });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '급여와 정기지출 화면' })).not.toBeInTheDocument();
  await user.click(recovery);
  expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
});
