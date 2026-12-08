import { isAxiosError } from 'axios';
import type { PlanDetail, PlanLine, ExecutionReceipt } from './dashboard';
import { apiClient, type ApiResponse } from './client';

export type AnalysisSession = {
  runId: string;
  salaryId: string;
  principalKrw: number;
  unallocatedKrw: number;
  planVersion: number;
  revision: number;
  expiresAt: string;
};

type Issue = { code: string; message: string; retryable: boolean; shortfallKrw?: number | null };
export type AnalysisRun = {
  runId: string;
  revision: number;
  planVersion: number;
  factPackVersion: number | null;
  mode: string;
  isCurrent: boolean;
  state: string;
  phase: string;
  expiresAt: string;
  issues: Issue[];
  currentQuestion: null | {
    questionId: string;
    askedBy?: 'COMMON' | 'PUDDING' | 'WIBEE' | 'DOOJI';
    text: string;
    allowSkip: boolean;
    allowDirectAmount: boolean;
    requiresGlobalConfirmation: boolean;
    choices: { optionId: string; label: string }[];
  };
  dataAsOf?: string | null;
  opinions: { candidateId?: string; opponentRole?: string; status: string; challengeMessageId?: string | null; replyMessageId?: string | null; issues: Issue[] }[];
  speeches: { messageId: string; role: string; message: string; stage?: 'OPENING' | 'CHALLENGE' | 'REPLY'; seq?: number }[];
  impact: null | {
    previewId: string | null;
    executable: boolean | null;
    edited: PlanLine[];
    originalPostDepositScore?: number | null;
    editedPostDepositScore?: number | null;
    comparisonAsOf?: string | null;
    changes: { lineId: string; deltaKrw?: number; description: string }[];
    issues: Issue[];
    benefits: string[];
    tradeoffs: string[];
  };
};
export type Candidate = {
  candidateId: string;
  role: string;
  selectable: boolean;
  totalNewAllocationKrw?: number;
  lines: PlanLine[];
  premises?: string[];
  finalReason?: string | null;
  advantages: string[];
  drawbacks: string[];
  issues: Issue[];
};
type Candidates = {
  runId: string;
  revision: number;
  factPackVersion: number;
  candidates: Candidate[];
};
type Version = Pick<
  AnalysisRun,
  'planVersion' | 'revision' | 'factPackVersion'
>;
export type Check = {
  status: string;
  checkRef: string | null;
  planVersion: number;
  approvalId: string;
  lineId: string;
  requestedKrw: number;
  remainingKrw?: number;
  checkedAt?: string;
  availableKrw: number | null;
  currentlyExecutableKrw: number | null;
  expiresAt: string | null;
  requiresReapproval: boolean;
  existingExecutionId: string | null;
  issues: Issue[];
  quote: Quote | null;
};
export type Quote = {
  quoteRef: string;
  principalKrw: number;
  totalDebitKrw: number | null;
  feeKrw: number | null;
  settlementInterestKrw?: number | null;
  otherCostKrw?: number | null;
  validUntil: string;
};
export class WorkflowConflict extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly executionId?: string,
  ) {
    super(message);
  }
}

/** 서버가 명시적으로 거부한 요청은 같은 내용으로 자동 재전송하지 않는다. */
export class WorkflowRejected extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export type QuestionAnswer =
  | { answerType: 'OPTION'; optionId: string }
  | { answerType: 'DIRECT_AMOUNT'; amountKrw: number }
  | { answerType: 'SKIP' };

async function result<T>(request: Promise<{ data: ApiResponse<T> }>) {
  try {
    const { data } = await request;
    if (data?.success === true && data.data != null) return data.data;
    throw new Error(data?.error?.message ?? '분석 정보를 확인하지 못했어요.');
  } catch (error) {
    if (!isAxiosError<ApiResponse<unknown>>(error)) throw error;
    const conflict = error.response?.data?.error;
    if (error.response?.status === 409 && conflict?.code)
      throw new WorkflowConflict(
        conflict.message ?? '최신 상태를 확인해 주세요.',
        conflict.code,
        conflict.executionId,
      );
    const status = error.response?.status;
    // Explicit AI admission denials are not lost responses. Only recognize the
    // documented status/code pairs; generic gateway 429/503 remain uncertain.
    const aiAdmissionDenied =
      (status === 403 && conflict?.code === 'AI_ACCESS_DENIED') ||
      (status === 429 && conflict?.code === 'AI_BUDGET_EXHAUSTED') ||
      (status === 503 && (conflict?.code === 'AI_DISABLED' || conflict?.code === 'AI_BUDGET_UNAVAILABLE'));
    if (aiAdmissionDenied && status !== undefined) {
      throw new WorkflowRejected(
        `${conflict?.message?.trim() || 'AI 이용을 확인하지 못했어요.'} 담당자에게 확인해 주세요.`,
        status,
        conflict?.code,
      );
    }
    if (status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429) {
      throw new WorkflowRejected(
        conflict?.message ?? '요청 내용을 확인해 주세요.',
        status,
        conflict?.code,
      );
    }
    throw new Error(
      error.response?.data?.error?.message ??
        '서버와 연결하지 못했어요. 다시 시도해 주세요.',
      { cause: error },
    );
  }
}

const runPath = (runId: string) => `/runs/${encodeURIComponent(runId)}`;

export const apiAnalysisService = {
  create: (
    salaryId: string,
    principalKrw: number,
    key: string,
    signal: AbortSignal,
  ) =>
    result(
      apiClient.post<ApiResponse<AnalysisSession>>(
        '/runs',
        { salaryId, principalKrw },
        { headers: { 'Idempotency-Key': key }, signal },
      ),
    ),
  start: (
    session: Pick<AnalysisSession, 'runId' | 'planVersion' | 'revision'>,
    key: string,
    signal: AbortSignal,
  ) =>
    result(
      apiClient.post<ApiResponse<AnalysisRun>>(
        `${runPath(session.runId)}/start`,
        {
          planVersion: session.planVersion,
          revision: session.revision,
        },
        { headers: { 'Idempotency-Key': key }, signal },
      ),
    ),
  get: (runId: string, signal: AbortSignal) =>
    result(apiClient.get<ApiResponse<AnalysisRun>>(runPath(runId), { signal })),
  getCandidates: (runId: string, signal: AbortSignal) =>
    result(
      apiClient.get<ApiResponse<Candidates>>(`${runPath(runId)}/candidates`, {
        signal,
      }),
    ),
};

type Options = { signal: AbortSignal; key: string };
function write<T>(
  method: 'post' | 'put' | 'delete',
  url: string,
  data: unknown,
  { signal, key }: Options,
  keyed = true,
) {
  return result(
    apiClient.request<ApiResponse<T>>({
      method,
      url,
      data,
      signal,
      headers: keyed ? { 'Idempotency-Key': key } : undefined,
    }),
  );
}
const planPath = (id: string) => '/plans/' + encodeURIComponent(id);
const itemPath = (plan: string, item: string) =>
  planPath(plan) + '/items/' + encodeURIComponent(item);
export const workflowApi = {
  answer: (
    id: string,
    question: string,
    body: Pick<Version, 'revision' | 'factPackVersion'> &
      QuestionAnswer & { globalApplicationConfirmed: boolean },
    opts: Options,
  ) =>
    write<AnalysisRun>(
      'post',
      runPath(id) + '/questions/' + encodeURIComponent(question) + '/answers',
      body,
      opts,
    ),
  opinion: (
    id: string,
    body: Version & { candidateId: string; opponentRole: string },
    opts: Options,
  ) => write<AnalysisRun>('post', runPath(id) + '/opinions', body, opts),
  select: (
    id: string,
    body: Version & { candidateId: string },
    opts: Options,
  ) =>
    write<AnalysisSession>(
      'put',
      runPath(id) + '/selection',
      body,
      opts,
      false,
    ),
  revise: (
    id: string,
    body: Version & {
      items: Pick<PlanLine, 'lineId' | 'amountKrw' | 'executionDate'>[];
    },
    opts: Options,
  ) => write<AnalysisRun>('post', runPath(id) + '/revisions', body, opts),
  apply: (
    id: string,
    body: {
      salaryId: string;
      expectedPlanVersion: number;
      revision: number;
      factPackVersion: number | null;
      candidateId: string;
      source: 'CANDIDATE' | 'PREVIEW';
      previewId?: string;
    },
    opts: Options,
  ) =>
    write<PlanDetail['plan']>(
      'post',
      runPath(id) + '/apply',
      body,
      opts,
      false,
    ),
  cancel: (id: string, opts: Options) =>
    write('delete', runPath(id), undefined, opts, false),
  approve: (
    id: string,
    body: {
      planVersion: number;
      confirmed: true;
      confirmedQuotes: { lineId: string; quoteRef: string }[];
    },
    opts: Options,
  ) =>
    write<{ approvalId: string }>(
      'post',
      planPath(id) + '/approvals',
      body,
      opts,
    ),
  check: (
    plan: string,
    line: string,
    body: {
      approvalId: string;
      planVersion: number;
      requestedKrw: number;
      requestedPrincipalKrw?: number;
    },
    opts: Options,
  ) =>
    write<Check>(
      'post',
      itemPath(plan, line) + '/execution-check',
      body,
      opts,
      false,
    ),
  execute: (
    plan: string,
    line: string,
    body: {
      approvalId: string;
      planVersion: number;
      requestedKrw: number;
      confirmed: true;
      checkRef: string;
    },
    opts: Options,
  ) =>
    write<ExecutionReceipt>(
      'post',
      itemPath(plan, line) + '/executions',
      body,
      opts,
    ),
  receipt: (id: string, signal: AbortSignal) =>
    result(
      apiClient.get<ApiResponse<ExecutionReceipt>>(
        '/executions/' + encodeURIComponent(id),
        { signal },
      ),
    ),
};
