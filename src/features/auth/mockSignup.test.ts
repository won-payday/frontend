import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { signupFailure, type SignupFailure } from '../../api/auth';
import { mockSignup, readSignupScenario, type SignupMockScenario } from './mockSignup';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const input = { loginId: 'USER01', password: 'test-pass-1', name: '  체험사용자 ' };

async function settle<T>(promise: Promise<T>) {
  const result = promise.then((value) => ({ value }), (error: unknown) => ({ error }));
  await vi.advanceTimersByTimeAsync(1200);
  return result;
}

it('성공하면 앞뒤 공백을 뺀 닉네임으로 가짜 로그인 정보를 돌려준다', async () => {
  const result = await settle(mockSignup(input, new AbortController().signal));
  expect(result).toEqual({
    value: { accessToken: 'mock-signup-token', tokenType: 'Bearer', expiresIn: 3600, user: { id: 'mock-user', name: '체험사용자' } },
  });
});

it('최소 지연 전에는 끝나지 않는다', async () => {
  const done = vi.fn();
  void mockSignup(input, new AbortController().signal).then(done);
  await vi.advanceTimersByTimeAsync(1199);
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(done).toHaveBeenCalledOnce();
});

it.each(['PAYDAY', 'P01', 'P05'])('예약 아이디 %s는 사용할 수 없다', async (loginId) => {
  const result = await settle(mockSignup({ ...input, loginId }, new AbortController().signal));
  expect('error' in result && signupFailure(result.error)).toBe('loginIdUnavailable');
});

it.each<[SignupMockScenario, SignupFailure]>([
  ['invalid', 'invalid'],
  ['taken', 'loginIdUnavailable'],
  ['limit', 'limitReached'],
  ['rate', 'rateLimited'],
  ['disabled', 'disabled'],
  ['error', 'unavailable'],
])('%s 시나리오는 실제 API와 같이 %s로 분류된다', async (scenario, expected) => {
  const result = await settle(mockSignup(input, new AbortController().signal, scenario));
  expect('error' in result && signupFailure(result.error)).toBe(expected);
});

it('주소의 mock 값을 읽고 없거나 모르는 값이면 ok를 쓴다', () => {
  expect(readSignupScenario('')).toBe('ok');
  expect(readSignupScenario('?mock=unknown')).toBe('ok');
  expect(readSignupScenario('?mock=limit')).toBe('limit');
  expect(readSignupScenario('?foo=1&mock=disabled')).toBe('disabled');
});
