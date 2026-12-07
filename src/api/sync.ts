import axios from 'axios';
import { apiClient, type ApiResponse } from './client';

// 백엔드 OpenAPI(won-payday/backend docs/api/openapi.yaml) 기준 타입.
// 필드를 추가하거나 바꾸지 않는다. 차이가 있으면 백엔드 담당과 확인한다.

export type InstitutionCode = 'BANK' | 'CARD' | 'SECURITIES';

/** API-04 조회 범위별 결과. scope는 "기관:조회종류" 형식(예: BANK:ACCOUNT). */
export interface ScopeResult {
  scope: string;
  status: 'SUCCESS' | 'EMPTY' | 'PARTIAL' | 'FAILED' | 'NOT_CONNECTED' | 'UNKNOWN';
  asOf: string | null;
  itemCount: number | null;
  allPagesFetched: boolean;
  warning: string | null;
}

/** API-03 · API-04 공통 응답 */
export interface Sync {
  syncId: string;
  state: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  scopes: ScopeResult[];
}

/** API-03 · POST /syncs 요청. 최초 조회는 consentIds만, 실패 범위 재조회는 retryOfSyncId와 retryScopes를 함께 보낸다. */
export interface SyncInput {
  consentIds: string[];
  retryOfSyncId?: string;
  retryScopes?: string[];
}

/** 조회 API가 돌려준 오류. code 예: CONSENT_REQUIRED, SYNC_CONFLICT, IDEMPOTENCY_CONFLICT */
export class SyncApiError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = 'SyncApiError';
  }
}

/** 화면이 사용하는 조회 기능. 실제 API와 Mock이 같은 모양을 따른다. */
export interface SyncService {
  start(input: SyncInput, idempotencyKey: string, signal?: AbortSignal): Promise<Sync>;
  get(syncId: string, signal?: AbortSignal): Promise<Sync>;
}

function toSyncError(error: unknown): SyncApiError {
  if (axios.isAxiosError<ApiResponse<null>>(error)) {
    const body = error.response?.data?.error;
    return new SyncApiError(body?.message || '금융정보를 불러오지 못했어요.', body?.code);
  }
  return new SyncApiError('금융정보를 불러오지 못했어요.');
}

function unwrap(body: ApiResponse<Sync>): Sync {
  if (body?.success !== true || body.data == null) throw new SyncApiError(body?.error?.message || '금융정보를 불러오지 못했어요.', body?.error?.code);
  return body.data;
}

/** 실제 백엔드 API-03/04 호출 */
export const apiSyncService: SyncService = {
  async start(input, idempotencyKey, signal) {
    try {
      const { data } = await apiClient.post<ApiResponse<Sync>>('/syncs', input, { headers: { 'Idempotency-Key': idempotencyKey }, signal });
      return unwrap(data);
    } catch (error) {
      throw error instanceof SyncApiError ? error : toSyncError(error);
    }
  },
  async get(syncId, signal) {
    try {
      const { data } = await apiClient.get<ApiResponse<Sync>>(`/syncs/${encodeURIComponent(syncId)}`, { signal });
      return unwrap(data);
    } catch (error) {
      throw error instanceof SyncApiError ? error : toSyncError(error);
    }
  },
};
