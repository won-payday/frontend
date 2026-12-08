import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from './client';
import { apiAnalysisService, WorkflowRejected } from './analysis';

afterEach(() => vi.restoreAllMocks());

const start = () => apiAnalysisService.start({ runId: 'run', planVersion: 0, revision: 0 }, 'key', new AbortController().signal);

it.each([
  [403, 'AI_ACCESS_DENIED'],
  [429, 'AI_BUDGET_EXHAUSTED'],
  [503, 'AI_DISABLED'],
  [503, 'AI_BUDGET_UNAVAILABLE'],
] as const)('AI 접수 거절 %s %s는 확정 거절로 분류한다', async (status, code) => {
  vi.spyOn(apiClient, 'post').mockRejectedValue({ isAxiosError: true, response: { status, data: { success: false, data: null, error: { code, message: 'AI 이용 제한' } } } });
  const request = start();
  await expect(request).rejects.toBeInstanceOf(WorkflowRejected);
  await expect(request).rejects.toMatchObject({ status, code, message: 'AI 이용 제한 담당자에게 확인해 주세요.' });
});

it.each([
  [429, 'OPINION_REQUEST_LIMIT'],
  [429, undefined],
  [503, 'AI_CALL_FAILED'],
  [503, undefined],
] as const)('다른 %s %s 오류는 접수 거절로 단정하지 않는다', async (status, code) => {
  vi.spyOn(apiClient, 'post').mockRejectedValue({ isAxiosError: true, response: { status, data: { success: false, data: null, error: { code, message: '오류' } } } });
  await expect(start()).rejects.not.toBeInstanceOf(WorkflowRejected);
});
