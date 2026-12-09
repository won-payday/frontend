import type { InstitutionCode, ScopeResult } from '../../../api/sync';

export const INSTITUTIONS: InstitutionCode[] = ['BANK', 'CARD', 'SECURITIES'];

/**
 * 기관 한 곳의 조회 결과를 화면용 상태 하나로 요약한다.
 * - SUCCESS: 정상 조회 / EMPTY: 정상 조회했지만 보유 내역 없음(0원 아님)
 * - PARTIAL: 일부 범위만 성공 / FAILED: 조회 실패 또는 결과 미확인 / NOT_CONNECTED: 연결 안 됨
 */
export type InstitutionResult = 'SUCCESS' | 'EMPTY' | 'PARTIAL' | 'FAILED' | 'NOT_CONNECTED';

const RETRYABLE = new Set<ScopeResult['status']>(['FAILED', 'PARTIAL', 'UNKNOWN']);
const DONE = new Set<ScopeResult['status']>(['SUCCESS', 'EMPTY']);

export function scopesOf(institution: InstitutionCode, scopes: ScopeResult[]) {
  return scopes.filter((item) => item.scope.startsWith(`${institution}:`));
}

export function summarizeInstitution(institution: InstitutionCode, scopes: ScopeResult[]): InstitutionResult {
  const mine = scopesOf(institution, scopes);
  // 결과가 아예 없으면 성공으로 보지 않는다.
  if (mine.length === 0) return 'FAILED';
  if (mine.some((item) => item.status === 'NOT_CONNECTED')) return 'NOT_CONNECTED';
  if (mine.some((item) => RETRYABLE.has(item.status))) return mine.some((item) => DONE.has(item.status)) ? 'PARTIAL' : 'FAILED';
  if (mine.every((item) => item.status === 'EMPTY')) return 'EMPTY';
  return 'SUCCESS';
}

/** 다시 조회할 실패 범위(API-03 retryScopes). API-04의 FAILED/PARTIAL/UNKNOWN 식별자만 사용한다. */
export function retryableScopes(scopes: ScopeResult[]) {
  return scopes.filter((item) => RETRYABLE.has(item.status)).map((item) => item.scope);
}

/** 세 기관의 필수 조회가 모두 SUCCESS 또는 EMPTY일 때만 다음 단계로 갈 수 있다. */
export function canContinue(scopes: ScopeResult[]) {
  return INSTITUTIONS.every((institution) => {
    const result = summarizeInstitution(institution, scopes);
    return result === 'SUCCESS' || result === 'EMPTY';
  });
}
