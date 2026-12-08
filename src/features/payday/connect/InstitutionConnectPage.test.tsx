import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SyncApiError, type SyncService } from '../../../api/sync';
import { InstitutionConnectPage } from './InstitutionConnectPage';
import { createMockSyncService, type MockScenario } from './mockSyncService';

function NextPage() {
  const location = useLocation();
  return <p>다음 화면 {(location.state as { syncId?: string } | null)?.syncId}</p>;
}

function renderPage(service: SyncService, state?: unknown, revealMs = 5) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/payday/connect', state }]}>
      <Routes>
        <Route path="/payday/connect" element={<InstitutionConnectPage pollMs={5} revealMs={revealMs} service={service} />} />
        <Route path="/onboarding" element={<NextPage />} />
        <Route path="/payday/consent" element={<p>동의 화면</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const mock = (scenario: MockScenario) => createMockSyncService({ scenario, delayMs: 0 });
const row = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

describe('세 기관 금융정보 연결 화면', () => {
  it('연결 전에는 내 자산 보기를 누를 수 없다', () => {
    renderPage(mock('success'));
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '내 자산 보기' }).closest('.connect-action--inline')).not.toBeNull();
    expect(screen.getByRole('button', { name: '내 자산 보기' }).closest('.consent-action')).toBeNull();
    expect(screen.getAllByRole('button', { name: /연결하기$/ })).toHaveLength(4);
  });

  it('첫 조회 시작 응답을 기다리는 동안 다른 기관을 연결해도 조회는 한 번만 시작한다', async () => {
    const user = userEvent.setup();
    const service = mock('success');
    const realStart = service.start.bind(service);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const start = vi.spyOn(service, 'start').mockImplementation(async (...args) => { await gate; return realStart(...args); });
    renderPage(service);

    await user.click(screen.getByRole('button', { name: '우리은행 연결하기' }));
    await user.click(screen.getByRole('button', { name: '우리카드 연결하기' }));
    expect(start).toHaveBeenCalledTimes(1);

    release();
    expect(await within(row('우리카드')).findByLabelText('연결 완료')).toBeInTheDocument();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('기관을 하나씩 연결하면 누른 기관부터 결과를 보여주고, 세 곳을 모두 연결해야 다음 단계로 이동한다', async () => {
    const user = userEvent.setup();
    const service = mock('success');
    const start = vi.spyOn(service, 'start');
    renderPage(service);

    await user.click(screen.getByRole('button', { name: '우리은행 연결하기' }));
    // 첫 연결 때 세 기관 동의 ID로 조회를 한 번만 시작한다.
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith({ consentIds: ['contract-consent-bank', 'contract-consent-card', 'contract-consent-securities'] }, expect.any(String), expect.any(AbortSignal));
    expect(within(row('우리은행')).getByText('정보를 불러오는 중…')).toBeInTheDocument();
    expect(await within(row('우리은행')).findByLabelText('연결 완료')).toBeInTheDocument();
    expect(within(row('우리카드')).getByRole('button', { name: '우리카드 연결하기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: '우리카드 연결하기' }));
    await user.click(screen.getByRole('button', { name: '우리투자증권 연결하기' }));

    expect(await within(row('우리투자증권')).findByLabelText('연결 완료')).toBeInTheDocument();
    expect(screen.getAllByLabelText('연결 완료')).toHaveLength(3);
    expect(start).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: '내 자산 보기' }));
    expect(screen.getByText('다음 화면 mock_sync_1')).toBeInTheDocument();
  });

  it('동의 화면에서 받은 기관별 동의 ID로 조회한다', async () => {
    const user = userEvent.setup();
    const service = mock('success');
    const start = vi.spyOn(service, 'start');
    renderPage(service, { consentIds: ['c-bank', 'c-card', 'c-sec'] });
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    expect(start).toHaveBeenCalledWith({ consentIds: ['c-bank', 'c-card', 'c-sec'] }, expect.any(String), expect.any(AbortSignal));
  });

  it('전체 연결 중에는 버튼이 연결하는 중으로 바뀐다', async () => {
    const user = userEvent.setup();
    renderPage(mock('success'), undefined, 300);
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    expect(screen.getByRole('button', { name: '연결하는 중…' })).toBeDisabled();
    expect(await screen.findAllByLabelText('연결 완료')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: '연결하는 중…' })).not.toBeInTheDocument();
    expect(screen.getByText('3개 기관 연결 완료')).toBeInTheDocument();
  });

  it('여러 기관의 연결된 계좌 정보를 함께 펼쳐 볼 수 있다', async () => {
    const user = userEvent.setup();
    renderPage(mock('success'));
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    expect(await screen.findAllByLabelText('연결 완료')).toHaveLength(3);
    await user.click(within(row('우리은행')).getByRole('button', { name: '연결된 계좌 정보' }));
    await user.click(within(row('우리카드')).getByRole('button', { name: '연결된 계좌 정보' }));
    expect(screen.getByText('우리 신용대출 · 7316 · 남은 대출')).toBeInTheDocument();
    expect(screen.getByText('4,500,000원')).toBeInTheDocument();
    expect(screen.getByText('미납금')).toBeInTheDocument();
    expect(screen.getByText('40,000원')).toBeInTheDocument();
  });

  it('일부 실패하면 이동을 막고, 실패한 범위만 다시 조회한 뒤 진행한다', async () => {
    const user = userEvent.setup();
    const service = mock('partial');
    const start = vi.spyOn(service, 'start');
    renderPage(service);
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));

    expect(await within(row('우리은행')).findByText('일부 정보를 불러오지 못했어요')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();
    expect(screen.getByText('모든 기관의 정보를 불러와야 다음 단계로 갈 수 있어요.')).toBeInTheDocument();
    expect(screen.getByText('2 / 3개 기관 완료')).toBeInTheDocument();
    // 실패를 0원으로 보여주지 않는다.
    expect(screen.queryByText('0원')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '우리은행 다시 조회' }));
    expect(start).toHaveBeenLastCalledWith(
      { consentIds: expect.any(Array), retryOfSyncId: 'mock_sync_1', retryScopes: ['BANK:TRANSACTION'] },
      expect.any(String),
      expect.any(AbortSignal),
    );
    expect(await within(row('우리은행')).findByLabelText('연결 완료')).toBeInTheDocument();
    expect(screen.getAllByLabelText('연결 완료')).toHaveLength(3);
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeEnabled();
  });

  it('보유 내역이 없는 기관은 0원이 아닌 보유 없음으로 안내하고 진행할 수 있다', async () => {
    const user = userEvent.setup();
    renderPage(mock('empty'));
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    await screen.findAllByLabelText('연결 완료');
    await user.click(within(row('우리투자증권')).getByRole('button', { name: '연결된 계좌 정보' }));
    expect(screen.getByText('정상적으로 조회했지만 보유한 상품이 없어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeEnabled();
  });

  it('미연결 기관은 동의 화면으로 다시 안내한다', async () => {
    const user = userEvent.setup();
    renderPage(mock('not-connected'));
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    await user.click(await screen.findByRole('button', { name: '우리카드 다시 연결' }));
    expect(screen.getByText('동의 화면')).toBeInTheDocument();
  });

  it('기관별 결과가 성공이어도 서버가 COMPLETED가 아니면 다음 단계로 이동하지 않는다', async () => {
    const user = userEvent.setup();
    const service = mock('success');
    const get = service.get.bind(service);
    vi.spyOn(service, 'get').mockImplementation(async (...args) => {
      const result = await get(...args);
      return result.state === 'COMPLETED' ? { ...result, state: 'PARTIAL' } : result;
    });
    renderPage(service);
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    expect(await screen.findByText('모든 기관의 정보를 불러와야 다음 단계로 갈 수 있어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^다시 조회$/ })).toBeEnabled();
  });

  it.each(['start', 'get'] as const)('조회 %s 충돌 시 이전 조회를 폐기하고 전체 조회를 새로 요청한다', async (stage) => {
    const user = userEvent.setup();
    const service = mock('success');
    const start = vi.spyOn(service, 'start');
    const get = vi.spyOn(service, 'get');
    if (stage === 'start') start.mockRejectedValueOnce(new SyncApiError('conflict', 'SYNC_CONFLICT'));
    else get.mockRejectedValueOnce(new SyncApiError('conflict', 'SYNC_CONFLICT'));
    renderPage(service);
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('금융정보가 변경되었어요');
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeDisabled();
    const firstKey = start.mock.calls[0][1];
    await user.click(screen.getByRole('button', { name: /^다시 시도$/ }));
    expect(start).toHaveBeenCalledTimes(2);
    expect(start).toHaveBeenLastCalledWith({ consentIds: expect.any(Array) }, expect.any(String), expect.any(AbortSignal));
    expect(start.mock.calls[1][1]).not.toBe(firstKey);
    expect(await screen.findAllByLabelText('연결 완료')).toHaveLength(3);
    expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeEnabled();
  });

  it('동의가 만료되면 동의 화면으로 이동하도록 안내한다', async () => {
    const user = userEvent.setup();
    renderPage(mock('consent'));
    await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('동의가 만료되었거나 철회되었어요');
    await user.click(screen.getByRole('button', { name: '동의 화면으로 이동' }));
    expect(screen.getByText('동의 화면')).toBeInTheDocument();
  });
});


it('연결 대상과 기관별 완료 상태를 명확하게 제공한다', async () => {
  const user = userEvent.setup();
  renderPage(mock('empty'));
  expect(screen.getByRole('region', { name: '연결 대상 금융기관' })).toBeInTheDocument();
  expect(screen.getByText('0 / 3개 기관 완료')).toHaveAttribute('role', 'status');
  await user.click(screen.getByRole('button', { name: '전체 연결하기' }));
  expect(await screen.findByText('보유 상품 없음')).toBeInTheDocument();
  expect(screen.getByText('3 / 3개 기관 완료')).toHaveAttribute('role', 'status');
  expect(screen.getByRole('button', { name: '내 자산 보기' })).toBeEnabled();
});
