import { SyncApiError, type ScopeResult, type Sync, type SyncInput, type SyncService } from '../../../api/sync';

/**
 * API-03/04 Mock (12/3 화면 시연용). 실제 API가 준비되면 InstitutionConnectPage의 기본 서비스를 apiSyncService로 바꾼다.
 * 주소 뒤에 ?mock=시나리오 를 붙여 상태를 바꿔볼 수 있다.
 * - success(기본): 세 기관 모두 성공
 * - partial: 우리은행 거래내역 조회 실패 → 다시 조회하면 성공
 * - failed: 우리카드 조회 실패 → 다시 조회하면 성공
 * - empty: 우리투자증권은 정상 조회했지만 보유 내역 없음
 * - not-connected: 우리카드 미연결
 * - consent: 동의 만료(CONSENT_REQUIRED)
 */
export type MockScenario = 'success' | 'partial' | 'failed' | 'empty' | 'not-connected' | 'consent';

const SCENARIOS: MockScenario[] = ['success', 'partial', 'failed', 'empty', 'not-connected', 'consent'];
const MOCK_SCOPES = ['BANK:ACCOUNT', 'BANK:TRANSACTION', 'CARD:ACCOUNT', 'SECURITIES:ACCOUNT'];
const AS_OF = '2026-12-01T09:00:00+09:00';

export function readMockScenario(search: string): MockScenario {
  const value = new URLSearchParams(search).get('mock');
  return SCENARIOS.find((item) => item === value) ?? 'success';
}

function result(scope: string, status: ScopeResult['status']): ScopeResult {
  const ok = status === 'SUCCESS' || status === 'EMPTY';
  return {
    scope,
    status,
    asOf: ok ? AS_OF : null,
    itemCount: status === 'SUCCESS' ? 1 : status === 'EMPTY' ? 0 : null,
    allPagesFetched: ok,
    warning: status === 'FAILED' ? '기관 응답 지연' : status === 'NOT_CONNECTED' ? '기관 연결 필요' : null,
  };
}

function firstResult(scope: string, scenario: MockScenario): ScopeResult {
  if (scenario === 'partial' && scope === 'BANK:TRANSACTION') return result(scope, 'FAILED');
  if (scenario === 'failed' && scope.startsWith('CARD:')) return result(scope, 'FAILED');
  if (scenario === 'empty' && scope.startsWith('SECURITIES:')) return result(scope, 'EMPTY');
  if (scenario === 'not-connected' && scope.startsWith('CARD:')) return result(scope, 'NOT_CONNECTED');
  return result(scope, 'SUCCESS');
}

type Job = { startedAt: number; scopes: ScopeResult[] };

export function createMockSyncService({ scenario = 'success', delayMs = 1400, now = () => Date.now(), successScopes }: { scenario?: MockScenario; delayMs?: number; now?: () => number; successScopes?: ScopeResult[] } = {}): SyncService {
  const jobs = new Map<string, Job>();
  let count = 0;

  return {
    async start(input: SyncInput) {
      if (scenario === 'consent') throw new SyncApiError('동의가 만료되었어요. 다시 동의해 주세요.', 'CONSENT_REQUIRED');
      if (input.consentIds.length !== 3) throw new SyncApiError('세 기관의 동의가 모두 필요해요.', 'CONSENT_REQUIRED');
      count += 1;
      const syncId = `mock_sync_${count}`;
      let scopes: ScopeResult[];
      if (input.retryOfSyncId && input.retryScopes) {
        // 재조회: 이전 성공 범위는 유지하고 실패 범위만 새 결과로 바꾼다(API-04 누적 상태).
        const parent = jobs.get(input.retryOfSyncId);
        if (!parent) throw new SyncApiError('이전 조회 결과를 찾을 수 없어요.', 'SYNC_CONFLICT');
        const retry = new Set(input.retryScopes);
        scopes = parent.scopes.map((item) => (retry.has(item.scope) ? result(item.scope, 'SUCCESS') : item));
      } else {
        scopes = successScopes && scenario === 'success' ? structuredClone(successScopes) : MOCK_SCOPES.map((scope) => firstResult(scope, scenario));
      }
      jobs.set(syncId, { startedAt: now(), scopes });
      return { syncId, state: 'QUEUED', scopes: [] };
    },
    async get(syncId: string) {
      const job = jobs.get(syncId);
      if (!job) throw new SyncApiError('조회 정보를 찾을 수 없어요.', 'COMMON_404');
      if (now() - job.startedAt < delayMs) return { syncId, state: 'RUNNING', scopes: [] };
      const allDone = job.scopes.every((item) => item.status === 'SUCCESS' || item.status === 'EMPTY');
      const noneDone = job.scopes.every((item) => item.status !== 'SUCCESS' && item.status !== 'EMPTY');
      const state: Sync['state'] = allDone ? 'COMPLETED' : noneDone ? 'FAILED' : 'PARTIAL';
      return { syncId, state, scopes: job.scopes };
    },
  };
}

/** 개발 확인용: 동의 화면(#8)에서 기관별 동의 ID를 아직 넘겨주지 않을 때 쓰는 백엔드 예시 ID */
export const DEMO_CONSENT_IDS = ['contract-consent-bank', 'contract-consent-card', 'contract-consent-securities'];
