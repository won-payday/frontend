import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { ApiResponse } from '../../api/client';
import type { LoginData, SignupInput } from '../../api/auth';
import { mockResponse } from '../allocation/mockResponse';

/**
 * API-33 회원가입 Mock (liveAuth가 false인 팀 시연 모드용).
 * 실패는 실제 API와 같은 status·응답 형식의 AxiosError로 보내 signupFailure()가 똑같이 분류하게 한다.
 * 주소 뒤에 ?mock=시나리오 를 붙여 실패 상태를 확인할 수 있다.
 * - ok(기본): 가입 성공(예약 아이디는 409)
 * - invalid: 400 입력값 오류
 * - taken: 409 LOGIN_ID_UNAVAILABLE
 * - limit: 429 SIGNUP_LIMIT_REACHED
 * - rate: 429 SIGNUP_RATE_LIMIT
 * - disabled: 503 회원가입 준비 중
 * - error: 500 서버 오류
 * 입력값(특히 비밀번호)은 저장하거나 기록하지 않는다.
 */
export type SignupMockScenario = 'ok' | 'invalid' | 'taken' | 'limit' | 'rate' | 'disabled' | 'error';

const SCENARIOS: SignupMockScenario[] = ['ok', 'invalid', 'taken', 'limit', 'rate', 'disabled', 'error'];

// 서버 예약 아이디 중 시연에 쓰이는 값. 실제 판단은 서버가 한다.
export function isReservedSignupLoginId(loginId: string): boolean {
  return /^(PAYDAY[0-9]*|P0[1-5])$/.test(loginId) || loginId.startsWith('STU');
}

const FAILURES: Record<Exclude<SignupMockScenario, 'ok'>, { status: number; code: string }> = {
  invalid: { status: 400, code: 'COMMON_400' },
  taken: { status: 409, code: 'LOGIN_ID_UNAVAILABLE' },
  limit: { status: 429, code: 'SIGNUP_LIMIT_REACHED' },
  rate: { status: 429, code: 'SIGNUP_RATE_LIMIT' },
  disabled: { status: 503, code: 'PAYDAY_TEMPORARILY_UNAVAILABLE' },
  error: { status: 500, code: 'COMMON_500' },
};

export function readSignupScenario(search: string): SignupMockScenario {
  const value = new URLSearchParams(search).get('mock');
  return SCENARIOS.find((item) => item === value) ?? 'ok';
}

function mockFailure(status: number, code: string): AxiosError<ApiResponse<null>> {
  const config: InternalAxiosRequestConfig = { url: '/auth/signup', method: 'post', headers: new AxiosHeaders() };
  const response: AxiosResponse<ApiResponse<null>> = {
    status,
    statusText: '',
    headers: {},
    config,
    data: { success: false, data: null, error: { code } },
  };
  const axiosCode = status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST;
  return new AxiosError(`Request failed with status code ${status}`, axiosCode, config, null, response);
}

export async function mockSignup(
  input: SignupInput,
  signal: AbortSignal,
  scenario: SignupMockScenario = 'ok',
): Promise<LoginData> {
  const failure = isReservedSignupLoginId(input.loginId) ? FAILURES.taken : scenario === 'ok' ? null : FAILURES[scenario];
  const name = input.name.trim();
  await mockResponse(null, 0, signal);
  if (failure) throw mockFailure(failure.status, failure.code);
  return {
    accessToken: 'mock-signup-token',
    tokenType: 'Bearer',
    expiresIn: 3600,
    user: { id: 'mock-user', name },
  };
}
