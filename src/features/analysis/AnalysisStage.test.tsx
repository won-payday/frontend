import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AnalysisStage } from './AnalysisStage';

it('객관적 분석 질문의 답을 받은 뒤 독립 해석으로 넘어간다', async () => {
  vi.useFakeTimers();
  const proto=HTMLDialogElement.prototype;
  const originalShow=proto.showModal, originalClose=proto.close;
  proto.showModal=function(){this.open=true;};
  proto.close=function(){this.open=false;};
  try {
    const next = vi.fn().mockResolvedValue(undefined);
    render(
      <AnalysisStage
        loadObjectiveQuestion={async () => ({
          title: '이 거래를 확인해 주세요',
          scenario: '매달 보내는 금액은 어떤 용도인가요?',
          choices: ['생활비', '내 계좌로 이체'],
        })}
        loadQuestion={next}
        loadPlans={async () => []}
        onReady={() => {}}
      />,
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    expect(screen.getByText('금융정보 확인')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '내 계좌로 이체' }));
    await act(async () => {});
    expect(next).toHaveBeenCalledWith(expect.any(AbortSignal), 1);
  } finally {
    proto.showModal=originalShow;
    proto.close=originalClose;
    vi.useRealTimers();
  }
});
