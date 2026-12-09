import { z } from 'zod';
import { assertRealApiAllowed } from '../app/serviceMode';

const userId = z.string().regex(/^user_[1-9][0-9]{0,18}$/);
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable();
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const notification = z.enum(['NOT_APPLICABLE','NOT_OPTED_IN','NOT_CREATED','PENDING','APP_ACKNOWLEDGED','OS_PROVIDER_ACCEPTED','FAILED_OR_UNKNOWN','SUPPRESSED','EXPIRED_UNCONFIRMED','UNKNOWN']);
const dateTime=z.string().refine(s=>Number.isFinite(Date.parse(s)));
const judgeDetail=z.object({registeredAt:dateTime,
  analysisStatus:z.enum(['NOT_RECORDED','RUNNING','NEEDS_INPUT','READY','BLOCKED','FAILED','EXPIRED']),
  confirmedPlan:z.boolean()});
const judgeEvent=z.object({registeredAccounts:count,maxAccounts:count.min(1).max(50),
  startsAt:dateTime,endsAt:dateTime}).refine(event=>Date.parse(event.startsAt)<Date.parse(event.endsAt));
const row = z.object({
  userId, displayName: z.string(), role: z.enum(['JUDGE','PRESENTER','RESERVE','MEMBER','STUDENT']),
  persona: z.string().nullable(), accountActive: z.literal(true),
  presence: z.enum(['ONLINE','RECENT','OFFLINE','UNKNOWN']), lastSeenAt: z.string().nullable(),
  setupEvidence: z.enum(['NOT_RECORDED','RECORDED_COMPLETE','RECORDED_INCOMPLETE','UNKNOWN']),
  salaryNotifications: z.boolean().nullable(), devicePushRegistered: z.boolean(),
  payrollStatus: z.enum(['NO_APPROVED_SOURCE','CHECK_REQUIRED','PAID_RECORDED']),
  amountKrw: money, notificationStatus: notification,
  judge:z.unknown().optional(),
});
const rawPage = z.object({ registeredUsers: count, onlineUsers: count.nullable(), presenceEnabled: z.boolean(),
  observedAt:dateTime, nextCursor:userId.nullable(), users:z.array(row).max(50), judgeEvent:z.unknown().optional() });
type RawUser=z.infer<typeof row>;
type JudgeDetail=z.infer<typeof judgeDetail>;
type JudgeEvent=z.infer<typeof judgeEvent>;
const session = z.object({ authenticated: z.literal(true), expiresAtEpochSeconds: count });
const candidate = z.object({ userId, role: z.string(), persona: z.string().nullable(),
  status: z.enum(['READY','ALREADY_PAID','BLOCKED','NOT_APPROVED','NO_APPROVED_SOURCE','UNKNOWN']),
  reason: z.string().nullable(), amountKrw: money });
export const MAX_PAYROLL_TARGETS=100;
const MAX_PAYROLL_TICKET_LENGTH=48000;
const PAYROLL_TIMEOUT_MS=120000;
const preview = z.object({ operationId: z.string().uuid(), demoDate: z.string(), expiresAtEpochSeconds: count,
  candidates: z.array(candidate).max(MAX_PAYROLL_TARGETS), eligibleCount: count.max(MAX_PAYROLL_TARGETS), ticket: z.string().min(1).max(MAX_PAYROLL_TICKET_LENGTH).nullable() });
const payment = z.object({ userId, state: z.enum(['PAID','ALREADY_PAID','BLOCKED','UNKNOWN']), reason: z.string().nullable(),
  amountKrw: money, salaryId: z.string().nullable(), creditedAt: z.string().nullable(), notificationStatus: notification });
const result = z.object({ operationId: z.string().uuid(), demoDate: z.string(), results: z.array(payment).max(MAX_PAYROLL_TARGETS) });

const resetRow = z.object({userId,displayName:z.string(),status:z.enum(['READY','NO_ACCOUNT','NO_BASELINE','IDENTITY_CHANGED','INACTIVE_ACCOUNT','BASELINE_DATE_MISMATCH','SCHEMA_CHANGED','WORK_UNRESOLVED']),baselineDate:z.string().nullable(),generation:count.nullable()});
const resetRoster = z.object({registeredUsers:count,businessDate:z.string(),nextCursor:userId.nullable(),users:z.array(resetRow).max(50)});
const resetPreview = z.object({operationId:z.string().uuid(),businessDate:z.string(),expiresAtEpochSeconds:count,candidates:z.array(resetRow).max(100),eligibleCount:count.max(100),ticket:z.string().min(1).max(24000).nullable()});
const resetResult = z.object({operationId:z.string().uuid(),businessDate:z.string(),results:z.array(z.object({userId,generation:count.min(1),state:z.literal('RESET')})).min(1).max(100)});
export type ResetRow=z.infer<typeof resetRow>;
export type ResetRoster=z.infer<typeof resetRoster>;
export type ResetPreview=z.infer<typeof resetPreview>;
export type ResetResult=z.infer<typeof resetResult>;

export type AdminUser = Omit<RawUser,'judge'> & {judge?:JudgeDetail|null};
export type AdminPage = Omit<z.infer<typeof rawPage>,'users'|'judgeEvent'> & {
  users:AdminUser[];judgeEvent?:JudgeEvent|null;judgeEvidenceInvalid?:boolean;
};
export type AdminSession = z.infer<typeof session>;
export type AdminPreview = z.infer<typeof preview>;
export type AdminResult = z.infer<typeof result>;
export type PayrollScope = { scope: 'ALL'; userIds: [] } | { scope: 'SELECTED'; userIds: string[] };

export class AdminApiError extends Error {
  constructor(public readonly status: number, public readonly code?: 'ADMIN_BATCH_LIMIT') {
    super(status === 409 && code === 'ADMIN_BATCH_LIMIT' ? '전체 승인 대상이 100명을 초과했어요. 100명 이하씩 선택해 월급을 지급해 주세요.'
      : status === 401 ? '관리자 자격을 다시 확인해 주세요.'
      : status === 403 ? '승인된 HTTPS 출처 또는 관리자 권한을 확인해 주세요.'
      : status === 429 ? '요청 한도에 도달했어요. 잠시 후 직접 갱신해 주세요.'
      : status === 503 ? '관리자 운영이 중지되었거나 행사 시간이 끝났어요.'
      : '서버 상태를 확인하지 못했어요. 다시 확인해 주세요.');
    this.name = 'AdminApiError';
  }
}

// 고객 JWT 인터셉터, 쿠키, 환경별 외부 API 주소와 분리한다.
// 토큰/ticket을 URL, 스토리지, 오류, 로그, Query key에 넣지 않는다.
async function request<T>(token: string, path: string, schema: z.ZodType<T>, signal?: AbortSignal, body?: object, timeoutMillis=20000): Promise<T> {
  assertRealApiAllowed();
  if (window.location.protocol !== 'https:' || window.top !== window.self || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new AdminApiError(403);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timeout = window.setTimeout(cancel,timeoutMillis);
  try {
    const response = await fetch(new URL('/api/v1/internal/admin' + path, window.location.origin), {
      method: body ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error',
      referrerPolicy: 'no-referrer', signal: controller.signal,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, 'X-Payday-Admin': '1',
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      // 전체 지급의 업무 상한은 인증 실패가 아니다. 고정 코드만 해석하고 서버 원문은 표시하지 않는다.
      if(path==='/payroll/preview'&&response.status===409){
        const failure=await response.json().catch(()=>null);
        if(failure?.success===false&&failure?.error?.code==='ADMIN_BATCH_LIMIT')
          throw new AdminApiError(409,'ADMIN_BATCH_LIMIT');
      }
      throw new AdminApiError(response.status);
    }
    const raw = await response.json();
    if (raw?.success !== true) throw new Error();
    return schema.parse(raw.data);
  } catch(e) {
    if(e instanceof AdminApiError)throw e;
    throw new AdminApiError(0);
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort',cancel);
  }
}

export const adminApi = {
  session: (token: string, signal?: AbortSignal) => request(token,'/session',session,signal),
  async users(token: string, signal?: AbortSignal): Promise<AdminPage> {
    const first = await request(token,'/users?size=50',rawPage,signal);
    const users: RawUser[] = [];
    let current = first;
    let lastId: string | null = null;
    // keyset는 내부 bigint ID의 오름차순이다. Number 변환으로 큰 ID를 반올림하지 않는다.
    const follows = (next: string, previous: string) =>
      next.length > previous.length || (next.length === previous.length && next > previous);
    for (;;) {
      if (signal?.aborted || current.users.length > current.registeredUsers
        || current.presenceEnabled !== first.presenceEnabled
        || (!current.presenceEnabled && current.onlineUsers !== null)) throw new AdminApiError(0);
      for (const user of current.users) {
        if (lastId !== null && !follows(user.userId,lastId)) throw new AdminApiError(0);
        users.push(user);
        lastId = user.userId;
      }
      // 전체 등록 수는 첫 관측치다. 순회 도중 가입으로 범위를 넘으면 부분 목록 대신 오류로 처리한다.
      // 다음 자동/수동 조회는 새 관측치에서 시작한다. 조회 총수에 지급 배치 100명 제한을 적용하지 않는다.
      if (users.length > first.registeredUsers) throw new AdminApiError(0);
      const cursor = current.nextCursor;
      if (cursor === null) break;
      if (current.users.length !== 50 || cursor !== lastId || users.length >= first.registeredUsers)
        throw new AdminApiError(0);
      current = await request(token,'/users?size=50&cursor='+encodeURIComponent(cursor),rawPage,signal);
    }
    // 읽기 전용 행사 증빙은 기본 고객 목록·지급 승인과 분리한다.
    // 하나라도 불일치하면 행사 집계 전체를 미확인으로 내리고 증빙을 모두 제거한다.
    // 기본 행, 인증, cursor, 등록 수, 지급/확인권 검증은 기존처럼 실패 시 차단한다.
    const parsedEvent=judgeEvent.nullable().optional().safeParse(first.judgeEvent);
    const event=parsedEvent.success?parsedEvent.data:null;
    let invalid=!parsedEvent.success;
    const verified:AdminUser[]=users.map(({judge:rawJudge,...user})=>{
      const parsed=judgeDetail.nullable().optional().safeParse(rawJudge);
      if(!parsed.success){invalid=true;return {...user,judge:null};}
      const detail=parsed.data;
      if(detail&&(!event||user.role!=='JUDGE'||!/^심사위원[0-9]{2}$/.test(user.displayName)
        ||!/^P0[1-5]$/.test(user.persona??'')
        ||Date.parse(detail.registeredAt)<Date.parse(event.startsAt)
        ||Date.parse(detail.registeredAt)>=Date.parse(event.endsAt))){
        invalid=true;return {...user,judge:null};
      }
      return {...user,judge:detail};
    });
    return {...first,nextCursor:null,judgeEvent:invalid?null:event,judgeEvidenceInvalid:invalid,
      users:invalid?verified.map(user=>({...user,judge:null})):verified};
  },
  async preview(token: string, input: PayrollScope, signal?: AbortSignal): Promise<AdminPreview> {
    if ((input.scope === 'ALL' && input.userIds.length !== 0)
      || (input.scope === 'SELECTED' && (input.userIds.length < 1 || input.userIds.length > MAX_PAYROLL_TARGETS
        || new Set(input.userIds).size !== input.userIds.length || input.userIds.some(id => !userId.safeParse(id).success)))) throw new AdminApiError(400);
    const value = await request(token,'/payroll/preview',preview,signal,input,PAYROLL_TIMEOUT_MS);
    const ready = value.candidates.filter(c => c.status === 'READY');
    if (ready.length !== value.eligibleCount || (ready.length > 0) !== Boolean(value.ticket)
      || ready.some(c => c.amountKrw === null || c.amountKrw <= 0)
      || new Set(value.candidates.map(c => c.userId)).size !== value.candidates.length
      || (input.scope === 'SELECTED' && (value.candidates.length !== input.userIds.length || value.candidates.some(c => !input.userIds.includes(c.userId)))))
      throw new AdminApiError(0);
    return value;
  },
  async confirm(token: string, confirmed: AdminPreview): Promise<AdminResult> {
    if (!confirmed.ticket || confirmed.expiresAtEpochSeconds <= Date.now()/1000) throw new AdminApiError(400);
    const value = await request(token,'/payroll/confirm',result,undefined,{ ticket: confirmed.ticket },PAYROLL_TIMEOUT_MS);
    const ready = confirmed.candidates.filter(c => c.status === 'READY');
    if (value.operationId !== confirmed.operationId || value.demoDate !== confirmed.demoDate
      || value.results.length !== ready.length || new Set(value.results.map(r => r.userId)).size !== ready.length
      || value.results.some(r => !ready.some(c => c.userId === r.userId))) throw new AdminApiError(0);
    return value;
  },
  async resetUsers(token:string,cursor:string|null,signal?:AbortSignal):Promise<ResetRoster>{
    if(cursor!==null&&!userId.safeParse(cursor).success)throw new AdminApiError(400);
    const value=await request(token,'/reset/users?size=50'+(cursor?'&cursor='+encodeURIComponent(cursor):''),resetRoster,signal);
    if(new Set(value.users.map(u=>u.userId)).size!==value.users.length||value.users.length>value.registeredUsers
      ||(value.nextCursor!==null&&(value.nextCursor===cursor||value.nextCursor!==value.users.at(-1)?.userId)))throw new AdminApiError(0);
    return value;
  },
  async resetPreview(token:string,input:PayrollScope,signal?:AbortSignal):Promise<ResetPreview>{
    if((input.scope==='ALL'&&input.userIds.length!==0)||(input.scope==='SELECTED'&&(!input.userIds.length
      ||input.userIds.length>50||new Set(input.userIds).size!==input.userIds.length
      ||input.userIds.some(id=>!userId.safeParse(id).success))))throw new AdminApiError(400);
    const value=await request(token,'/reset/preview',resetPreview,signal,input);
    const ready=value.candidates.filter(c=>c.status==='READY'&&c.generation!==null);
    if(ready.length!==value.eligibleCount||Boolean(value.ticket)!==(ready.length>0&&ready.length===value.candidates.length)
      ||new Set(value.candidates.map(c=>c.userId)).size!==value.candidates.length
      ||(input.scope==='SELECTED'&&(value.candidates.length!==input.userIds.length||value.candidates.some(c=>!input.userIds.includes(c.userId)))))throw new AdminApiError(0);
    return value;
  },
  async resetConfirm(token:string,confirmed:ResetPreview,confirmation:string):Promise<ResetResult>{
    if(confirmation!=='초기화'||!confirmed.ticket||confirmed.expiresAtEpochSeconds<=Date.now()/1000
      ||!confirmed.candidates.length||confirmed.candidates.some(c=>c.status!=='READY'||c.generation===null))throw new AdminApiError(400);
    const value=await request(token,'/reset/confirm',resetResult,undefined,{ticket:confirmed.ticket,confirmation},120000);
    if(value.operationId!==confirmed.operationId||value.businessDate!==confirmed.businessDate
      ||value.results.length!==confirmed.candidates.length||new Set(value.results.map(r=>r.userId)).size!==value.results.length
      ||value.results.some(r=>!confirmed.candidates.some(c=>c.userId===r.userId&&c.generation!==null&&r.generation===c.generation+1)))throw new AdminApiError(0);
    return value;
  },
};
