import { AxiosError, CanceledError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { Expense } from '../../api/onboarding';
import { applyExpenseChanges, expenseResponse, validExpenseSchedules } from './demoExpenses';
import type { AnalysisRun, AnalysisSession, Check } from '../../api/analysis';
import type { ExecutionReceipt, Home, PlanDetail } from '../../api/dashboard';
import { isDemoDocument } from '../../app/serviceMode';
import { DEMO_STORAGE_PREFIX } from '../../app/demoSession';
import { AS_OF, EXEC_AS_OF, DEMO_DATE, SALARY_ID, PLAN_ID, ROLES, isRole, type Role, presetFor, variantForSchedules, LIVING_VARIABLE, assets, expenses, payroll, salary, candidate, candidateId, calendar, opening } from './publicScenario';

type Phase = 'draft' | 'question' | 'ready';
type Opinion = { role: Role; opponent: Role };
type State = { schema: 3; schedules: Expense[]; expenseWrites: {key:string; signature:string}[]; notifications: boolean|null; completed: boolean; run: { id: string; principalKrw: number; phase: Phase; revision: number; selected: Role|null; opinions: Opinion[] }|null; applied: Role|null; appliedPrincipal: number|null; appliedRun: string|null; approved: boolean; executed: boolean };
const KEY = DEMO_STORAGE_PREFIX + 'flow-v3';
const fresh = ():State => ({schema:3, schedules:expenses().schedules, expenseWrites:[], notifications:null, completed:false, run:null, applied:null, appliedPrincipal:null, appliedRun:null, approved:false, executed:false});
function restore():State {
  try {
    const s=JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as State|null;
    if (!s || s.schema!==3 || !validExpenseSchedules(s.schedules) || !Array.isArray(s.expenseWrites) || s.expenseWrites.length>100 || !s.expenseWrites.every(w=>w&&typeof w.key==='string'&&w.key.length<=200&&typeof w.signature==='string'&&w.signature.length<=1500) || typeof s.completed!=='boolean' || (s.notifications!==null && typeof s.notifications!=='boolean') ||
      (s.applied!==null&&(!isRole(s.applied)||!presetFor(s.appliedPrincipal,variantForSchedules(s.schedules)))) || (!s.applied&&s.appliedPrincipal!==null) || (s.appliedRun!==null&&typeof s.appliedRun!=='string') ||
      typeof s.approved!=='boolean' || typeof s.executed!=='boolean' || (s.executed&&(!s.approved||s.applied!=='DOOJI'||!presetFor(s.appliedPrincipal,variantForSchedules(s.schedules))?.direct)) ||
      (s.approved&&!s.applied) || (Boolean(s.applied)!==Boolean(s.appliedRun)) || (s.completed&&s.notifications===null) ||
      ((s.run||s.applied)&&!s.completed) || (s.run&&s.applied) ||
      (s.run&&(typeof s.run.id!=='string'||!presetFor(s.run.principalKrw,variantForSchedules(s.schedules))||!['draft','question','ready'].includes(s.run.phase)||![1,2].includes(s.run.revision)||
      (s.run.selected!==null&&!isRole(s.run.selected))||!Array.isArray(s.run.opinions)||s.run.opinions.length>6||
      !s.run.opinions.every(o=>o&&isRole(o.role)&&isRole(o.opponent)&&o.role!==o.opponent)))) return fresh();
    return s;
  } catch { return fresh(); }
}
let state:State|undefined;
let checked:Check|null=null;
const getState=()=>state??=restore();
const variantOf=(s=getState())=>variantForSchedules(s.schedules)!;
function save() {
  try { sessionStorage.setItem(KEY,JSON.stringify(getState())); } catch { /* 저장 차단 시 현재 문서에서만 유지 */ }
}
class Rejection extends Error { constructor(readonly status:number,readonly code:string,message:string){super(message);} }
function requireThat(condition:unknown, message:string, code='INVALID_INPUT', status=422): asserts condition {
  if(!condition) throw new Rejection(status,code,message);
}
const missing=()=>new Rejection(404,'RUN_NOT_AVAILABLE','이 분석을 찾을 수 없어요. 대시보드에서 다시 시작해 주세요.');
const unsupported='이번 체험에서는 화면에 표시된 준비된 원금과 기본 급여 설정으로만 분석할 수 있어요.';
const now=()=>new Date().toISOString();
const expires=()=>new Date(Date.now()+5*60_000).toISOString();
const uuid=()=>globalThis.crypto?.randomUUID?.() ?? 'demo-'+Date.now()+'-'+Math.random().toString(16).slice(2);
function session(run:NonNullable<State['run']>):AnalysisSession {
  const preset = presetFor(run.principalKrw,variantOf())!;
  return {runId:run.id,salaryId:SALARY_ID,principalKrw:preset.principalKrw,unallocatedKrw:preset.unallocatedKrw,planVersion:0,revision:run.revision,expiresAt:expires()};
}
function runView(run:NonNullable<State['run']>):AnalysisRun {
  const ready=run.phase==='ready';
  const preset = presetFor(run.principalKrw,variantOf())!;
  const speeches:AnalysisRun['speeches']=ready?ROLES.map((role,i)=>({messageId:'demo-open-'+role,role,message:opening(role,preset,variantOf()),stage:'OPENING',seq:i+1})):[];
  for(const o of run.opinions){
    const challenge=o.role==='DOOJI'&&preset.direct?'증권계좌에 입금한 뒤에도 생활비와 약정 납부 금액은 남겨 두어야 해요.':'현금으로 유지하는 대신 추가 저축이나 투자를 하지 않는 이유가 궁금해요.';
    const reply=opening(o.role,preset,variantOf());
    speeches.push({messageId:'demo-challenge-'+o.role+'-'+o.opponent,role:o.opponent,message:challenge,stage:'CHALLENGE',seq:speeches.length+1},{messageId:'demo-reply-'+o.role+'-'+o.opponent,role:o.role,message:reply,stage:'REPLY',seq:speeches.length+2});
  }
  return {...session(run),mode:'INITIAL',isCurrent:true,phase:ready?'COMPLETE':'ANALYZE',
    state:ready?'READY':run.phase==='question'?'NEEDS_INPUT':'RUNNING',factPackVersion:ready?1:null,
    currentQuestion:run.phase==='question'?{questionId:'demo-variable-question',askedBy:'COMMON',text:'최근 급여 주기의 평균 변동생활비 20만원을 기준으로 계획할까요?',allowSkip:true,allowDirectAmount:false,requiresGlobalConfirmation:true,choices:[{optionId:'demo-average',label:'평균 200,000원 기준으로 분석'}]}:null,
    dataAsOf:AS_OF,opinions:run.opinions.map(o=>({candidateId:candidateId(o.role),opponentRole:o.opponent,status:'COMPLETED',issues:[]})),speeches,impact:null,issues:[]};
}
function plan(s:State):PlanDetail {
  requireThat(s.applied,'적용된 배분 계획을 찾을 수 없어요.','PLAN_NOT_AVAILABLE',404);
  const preset = presetFor(s.appliedPrincipal,variantForSchedules(s.schedules))!;
  return {plan:{planId:PLAN_ID,salaryId:SALARY_ID,principalKrw:preset.principalKrw,unallocatedKrw:preset.unallocatedKrw,version:1,
    status:s.executed?'COMPLETED':s.approved?'APPROVED':'READY_FOR_CONFIRMATION',approvalId:s.approved?'demo-approval':null},
    selectedRole:s.applied,latest:candidate(s.applied,preset,variantOf(s)).lines,executions:s.executed?[receipt()]:[],approvalQuotes:[]};
}
function receipt():ExecutionReceipt {
  const amount = variantOf().surplusKrw;
  return {executionId:'demo-execution',lineId:candidateId('DOOJI')+'-investment',status:'SUCCEEDED',requestedKrw:amount,executedKrw:amount,remainingKrw:0,asOf:EXEC_AS_OF,reason:null,investmentFollowupAvailable:false};
}
function dashboard(s:State):Home {
  const hasPlan=!!s.applied;
  const variant=variantOf(s);
  return {hasPlan,asOf:s.executed?EXEC_AS_OF:AS_OF,currentSalaryId:null,availableSalaryId:s.completed&&!hasPlan?SALARY_ID:null,
    reservedKrw:hasPlan?variant.fixedLivingKrw:null,remainingLivingKrw:hasPlan?LIVING_VARIABLE:null,spentKrw:hasPlan?0:null,
    pending:s.applied==='DOOJI'&&presetFor(s.appliedPrincipal,variantForSchedules(s.schedules))?.direct&&!s.executed?[{lineId:candidateId('DOOJI')+'-investment',planId:PLAN_ID,label:'증권계좌에 넣기',dueDate:DEMO_DATE,amountKrw:variant.surplusKrw,remainingKrw:variant.surplusKrw,status:'PENDING'}]:[]};
}
function bodyOf(data:unknown):Record<string,unknown>{
  if(data==null||data==='')return {};
  const b=typeof data==='string'?JSON.parse(data) as unknown:data;
  requireThat(b&&typeof b==='object'&&!Array.isArray(b),'요청 형식을 확인해 주세요.');
  return b as Record<string,unknown>;
}
function validVersion(b:Record<string,unknown>,r:NonNullable<State['run']>,fact:number|null) {
  requireThat(b.revision===r.revision&&b.factPackVersion===fact,'최신 분석 상태를 확인해 주세요.','STALE_VERSION',409);
}
function dispatch(method:string,url:URL,b:Record<string,unknown>,idempotencyKey:unknown):unknown{
  const s=getState(),p=url.pathname,variant=variantOf(s);
  const get=method==='get',post=method==='post',put=method==='put';
  if(get&&p==='/entry')return {completed:s.completed,next:s.completed?'DASHBOARD':'CONNECT'};
  if(get&&p==='/assets')return assets(s.executed,s.notifications!==null,variant);
  if(get&&p==='/expenses')return expenseResponse(s.schedules);
  if(p==='/expenses'&&method==='patch'){
    requireThat(typeof idempotencyKey==='string'&&idempotencyKey.length>0&&idempotencyKey.length<=200,'저장 요청을 다시 확인해 주세요.');
    const signature=JSON.stringify(b.changes??null);
    requireThat(signature.length<=1500,'정기지출 입력 내용을 확인해 주세요.');
    const previous=s.expenseWrites.find(w=>w.key===idempotencyKey);
    if(previous){
      requireThat(previous.signature===signature,'이미 처리한 저장 요청과 내용이 달라요.','STALE_VERSION',409);
      return expenseResponse(s.schedules);
    }
    requireThat(!s.run&&!s.applied,'진행 중이거나 적용된 배분 계획이 있어요. 분석을 취소하거나 체험을 초기화해 주세요.','STALE_VERSION',409);
    requireThat(s.expenseWrites.length<100,'체험 저장 횟수를 모두 사용했어요. 초기화 후 다시 시도해 주세요.');
    let next:Expense[];
    try { next=applyExpenseChanges(s.schedules,b.changes,uuid); }
    catch(error){throw new Rejection(422,'INVALID_INPUT',error instanceof Error?error.message:'정기지출 입력을 확인해 주세요.');}
    s.schedules=next;s.expenseWrites.push({key:idempotencyKey,signature});save();
    return expenseResponse(s.schedules);
  }
  if(p==='/settings/payroll'&&get)return s.notifications===null?{configured:false,salaryAccountRef:null,livingAccountRef:null,employer:null,payday:null,notifications:null,paydayShiftRule:null}:{configured:true,...payroll(s.notifications)};
  if(p==='/settings/payroll'&&put){
    requireThat(typeof b.notifications==='boolean',unsupported);
    const expected=payroll(b.notifications);
    requireThat(Object.entries(expected).every(([k,v])=>b[k]===v),unsupported);
    s.notifications=b.notifications;save();return expected;
  }
  if(p==='/onboarding/complete'&&post){requireThat(s.notifications!==null,'먼저 기본 급여 설정을 저장해 주세요.','SETUP_INCOMPLETE');s.completed=true;save();return {completed:true,next:'DASHBOARD'};}
  if(get&&p==='/dashboard')return dashboard(s);
  if(get&&p==='/calendar'){const month=url.searchParams.get('month');requireThat(month&&/^\d{4}-\d{2}$/.test(month),'조회할 월을 확인해 주세요.');return calendar(month,s.executed,s.applied==='DOOJI'&&presetFor(s.appliedPrincipal,variant)?.direct===true&&!s.executed,s.schedules,variant);}
  if(get&&p==='/plans')return {items:s.applied?[{planId:PLAN_ID,salaryId:SALARY_ID,selectedRole:s.applied,principalKrw:presetFor(s.appliedPrincipal,variantForSchedules(s.schedules))!.principalKrw,actualExecutedKrw:s.executed?variant.surplusKrw:0,status:plan(s).plan.status,salaryDate:salary(false,false).creditedDate}]:[],nextCursor:null};
  if(get&&p==='/salaries/'+SALARY_ID)return salary(!!s.applied,url.searchParams.get('includeRecommendation')==='true',variant);
  if(post&&p==='/runs'){
    requireThat(s.completed,'최초 설정을 완료해 주세요.','SETUP_INCOMPLETE');
    requireThat(!s.applied,'이미 배분 계획을 적용한 월급이에요.','SALARY_ALREADY_PLANNED',409);
    const preset = presetFor(b.principalKrw,variant);
    requireThat(b.salaryId===SALARY_ID&&preset,unsupported);
    if(s.run&&s.run.phase!=='ready')requireThat(s.run.principalKrw===preset.principalKrw,'진행 중인 분석을 먼저 취소해 주세요.','STALE_VERSION',409);
    if(!s.run||s.run.phase==='ready')s.run={id:'demo-run-'+uuid(),principalKrw:preset.principalKrw,phase:'draft',revision:1,selected:null,opinions:[]};
    save();return session(s.run);
  }
  const m=/^\/runs\/([^/]+)(.*)$/.exec(p);
  if(m){
    const id=decodeURIComponent(m[1]),suffix=m[2];
    if(post&&suffix==='/apply'&&s.appliedRun===id&&s.applied&&b.candidateId===candidateId(s.applied)&&b.source==='CANDIDATE')return plan(s).plan;
    const r=s.run;if(!r||r.id!==id)throw missing();
    if(get&&!suffix)return runView(r);
    if(method==='delete'&&!suffix){s.run=null;save();return {cancelled:true};}
    if(post&&suffix==='/start'){requireThat(b.revision===r.revision&&b.planVersion===0,'최신 분석을 확인해 주세요.','STALE_VERSION',409);if(r.phase==='draft')r.phase=presetFor(r.principalKrw,variant)!.question?'question':'ready';save();return runView(r);}
    if(post&&suffix==='/questions/demo-variable-question/answers'){
      if(r.phase==='ready')return runView(r);
      requireThat(r.phase==='question','질문을 먼저 확인해 주세요.');
      validVersion(b,r,null);
      requireThat(b.answerType==='SKIP'||(b.answerType==='OPTION'&&b.optionId==='demo-average'&&b.globalApplicationConfirmed===true),unsupported);
      if(b.answerType==='OPTION')r.revision=2;
      r.phase='ready';save();return runView(r);
    }
    requireThat(r.phase==='ready','분석이 아직 준비되지 않았어요.','RUN_NOT_READY',409);
    if(get&&suffix==='/candidates')return {runId:r.id,revision:r.revision,factPackVersion:1,candidates:ROLES.map(role=>candidate(role,presetFor(r.principalKrw,variant)!,variant))};
    if(suffix==='/revisions'&&post)throw new Rejection(422,'INVALID_EDIT','학생 체험에서는 준비된 원안만 적용할 수 있어요. 금액·실행일 변경은 지원하지 않아요.');
    validVersion(b,r,1);
    const role=ROLES.find(x=>candidateId(x)===b.candidateId);
    requireThat(role,'배분안을 다시 선택해 주세요.','INVALID_CANDIDATE',409);
    if(suffix==='/opinions'&&post){
      requireThat(isRole(b.opponentRole)&&b.opponentRole!==role,'다른 친구를 선택해 주세요.','INVALID_OPPONENT');
      const opponent=b.opponentRole;
      if(!r.opinions.some(o=>o.role===role&&o.opponent===opponent)){r.opinions.push({role,opponent});save();}
      return runView(r);
    }
    if(suffix==='/selection'&&put){r.selected=role;save();return session(r);}
    if(suffix==='/apply'&&post){
      requireThat(r.selected===role&&b.source==='CANDIDATE'&&b.salaryId===SALARY_ID&&b.expectedPlanVersion===0,'선택한 원안을 다시 확인해 주세요.','APPLY_CONFLICT',409);
      s.applied=role;s.appliedPrincipal=r.principalKrw;s.appliedRun=id;s.run=null;save();return plan(s).plan;
    }
  }
  if(get&&p==='/plans/'+PLAN_ID)return plan(s);
  if(post&&p==='/plans/'+PLAN_ID+'/approvals'){
    const detail=plan(s);requireThat(b.planVersion===1&&b.confirmed===true&&Array.isArray(b.confirmedQuotes)&&b.confirmedQuotes.length===0,'승인 내용을 확인해 주세요.');
    s.approved=true;save();return {approvalId:'demo-approval',planId:PLAN_ID,planVersion:1,items:detail.latest};
  }
  const item=/^\/plans\/demo-p01-plan\/items\/([^/]+)\/(execution-check|executions)$/.exec(p);
  if(post&&item){
    const detail=plan(s),line=detail.latest.find(x=>x.lineId===decodeURIComponent(item[1]));
    requireThat(line&&s.approved&&b.approvalId==='demo-approval'&&b.planVersion===1,'승인된 계획을 확인해 주세요.','APPLY_CONFLICT',409);
    requireThat(line.timing==='NOW'&&line.purpose==='SECURITIES_DEPOSIT'&&b.requestedKrw===variant.surplusKrw,'자동 처리 예정 항목은 직접 실행할 수 없어요.','INVALID_INPUT');
    if(item[2]==='execution-check'){
      checked={status:s.executed?'BLOCKED':'READY',checkRef:s.executed?null:'demo-check-'+uuid(),planVersion:1,approvalId:'demo-approval',lineId:line.lineId,requestedKrw:variant.surplusKrw,remainingKrw:s.executed?0:variant.surplusKrw,checkedAt:now(),availableKrw:s.executed?0:variant.surplusKrw,currentlyExecutableKrw:s.executed?0:variant.surplusKrw,expiresAt:s.executed?null:expires(),requiresReapproval:false,existingExecutionId:s.executed?'demo-execution':null,issues:[],quote:null};
      return checked;
    }
    requireThat(b.confirmed===true&&checked?.checkRef&&b.checkRef===checked.checkRef&&checked.lineId===line.lineId&&checked.expiresAt&&Date.parse(checked.expiresAt)>Date.now(),'실행 전 확인을 다시 진행해 주세요.','CHECK_EXPIRED',409);
    requireThat(!s.executed,'이미 모의 입금이 완료됐어요.','ALREADY_EXECUTED',409);
    s.executed=true;checked=null;save();return receipt();
  }
  if(get&&p==='/executions/demo-execution'&&s.executed)return receipt();
  throw new Rejection(422,'INVALID_INPUT','이번 체험에서 지원하지 않는 기능이에요.');
}
export async function demoAdapter(config:InternalAxiosRequestConfig):Promise<AxiosResponse> {
  requireThat(isDemoDocument(),'공개 체험 전용 서비스입니다.');
  if(config.signal?.aborted)throw new CanceledError();
  const response=(data:unknown,status=200):AxiosResponse=>({data,status,statusText:String(status),headers:{},config});
  try{
    requireThat(config.url?.startsWith('/')&&!config.url.startsWith('//'),'지원하지 않는 체험 주소예요.');
    const url=new URL(config.url!,'https://demo.invalid');
    requireThat(url.origin==='https://demo.invalid','지원하지 않는 체험 주소예요.');
    if(config.params)for(const [k,v] of Object.entries(config.params))if(v!=null)url.searchParams.set(k,String(v));
    const data=dispatch(config.method?.toLowerCase()??'get',url,bodyOf(config.data),config.headers.get('Idempotency-Key'));
    return response({success:true,data:structuredClone(data),error:null});
  }catch(error){
    if(error instanceof Rejection)throw new AxiosError(error.message,AxiosError.ERR_BAD_REQUEST,config,undefined,response({success:false,data:null,error:{code:error.code,message:error.message}},error.status));
    throw error;
  }
}
