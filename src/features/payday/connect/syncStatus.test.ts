import { describe, expect, it } from 'vitest';
import type { ScopeResult } from '../../../api/sync';
import { canContinue, retryableScopes, summarizeInstitution } from './syncStatus';

const scope = (name: string, status: ScopeResult['status']): ScopeResult => ({ scope: name, status, asOf: null, itemCount: null, allPagesFetched: false, warning: null });

describe('기관별 조회 상태 요약', () => {
  it('정상 조회와 보유 내역 없음을 구분한다', () => {
    expect(summarizeInstitution('BANK', [scope('BANK:ACCOUNT', 'SUCCESS'), scope('BANK:TRANSACTION', 'EMPTY')])).toBe('SUCCESS');
    expect(summarizeInstitution('SECURITIES', [scope('SECURITIES:ACCOUNT', 'EMPTY')])).toBe('EMPTY');
  });

  it('일부 실패, 전체 실패, 미확인, 미연결을 구분한다', () => {
    expect(summarizeInstitution('BANK', [scope('BANK:ACCOUNT', 'SUCCESS'), scope('BANK:TRANSACTION', 'FAILED')])).toBe('PARTIAL');
    expect(summarizeInstitution('CARD', [scope('CARD:ACCOUNT', 'FAILED')])).toBe('FAILED');
    expect(summarizeInstitution('CARD', [scope('CARD:ACCOUNT', 'UNKNOWN')])).toBe('FAILED');
    expect(summarizeInstitution('CARD', [scope('CARD:ACCOUNT', 'NOT_CONNECTED')])).toBe('NOT_CONNECTED');
  });

  it('결과가 없는 기관은 성공으로 보지 않는다', () => {
    expect(summarizeInstitution('CARD', [scope('BANK:ACCOUNT', 'SUCCESS')])).toBe('FAILED');
  });

  it('실패·부분·미확인 범위만 재조회 대상으로 고른다', () => {
    const scopes = [scope('BANK:ACCOUNT', 'SUCCESS'), scope('BANK:TRANSACTION', 'FAILED'), scope('CARD:ACCOUNT', 'PARTIAL'), scope('SECURITIES:ACCOUNT', 'UNKNOWN')];
    expect(retryableScopes(scopes)).toEqual(['BANK:TRANSACTION', 'CARD:ACCOUNT', 'SECURITIES:ACCOUNT']);
  });

  it('세 기관이 모두 성공 또는 보유 없음일 때만 다음 단계로 갈 수 있다', () => {
    const done = [scope('BANK:ACCOUNT', 'SUCCESS'), scope('CARD:ACCOUNT', 'SUCCESS'), scope('SECURITIES:ACCOUNT', 'EMPTY')];
    expect(canContinue(done)).toBe(true);
    expect(canContinue([...done.slice(0, 2), scope('SECURITIES:ACCOUNT', 'FAILED')])).toBe(false);
    expect(canContinue(done.slice(0, 2))).toBe(false);
  });
});
