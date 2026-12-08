import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { AnalysisRun } from '../../api/analysis';
import { MeetingResult } from './MeetingResult';

it('서버 seq 순서와 명시적 반박 연결을 유지한다', () => {
  const run: AnalysisRun = {
    runId: 'run-test', revision: 1, planVersion: 1, factPackVersion: 1,
    mode: 'USER_EDIT', isCurrent: true, state: 'READY', phase: 'COMPLETE',
    expiresAt: '2026-12-11T00:00:00Z', issues: [], currentQuestion: null, impact: null,
    speeches: [
    { messageId: 'reply', role: 'PUDDING', stage: 'REPLY', seq: 5, message: '답변' },
    { messageId: 'open', role: 'PUDDING', stage: 'OPENING', seq: 1, message: '발표 내용' },
    { messageId: 'challenge', role: 'WIBEE', stage: 'CHALLENGE', seq: 3, message: '반박 내용' },
    { messageId: 'other', role: 'DOOJI', stage: 'CHALLENGE', seq: 4, message: '별도 발언' },
  ], opinions: [{ candidateId: 'p', opponentRole: 'WIBEE', status: 'READY', challengeMessageId: 'challenge', replyMessageId: 'reply', issues: [] }] };
  render(<MeetingResult run={run} />);
  fireEvent.click(screen.getByText('친구들의 회의 내용'));
  expect(screen.getAllByRole('listitem').map(item => item.querySelector('p')?.textContent)).toEqual(['발표 내용', '반박 내용', '별도 발언', '답변']);
  expect(screen.getByRole('link', {name:'위비의 반박에 대한 답변'})).toHaveAttribute('href','#result-challenge');
  expect(screen.getAllByText('반박 내용')).toHaveLength(1);
});
