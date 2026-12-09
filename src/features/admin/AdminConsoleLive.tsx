import { PaydayLogo } from '../../components/brand/PaydayLogo';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ArrowRight, Bell, Clock3, Database, LayoutDashboard, LogOut, RefreshCw, Search, ShieldCheck, Users, Wallet } from 'lucide-react';
import { adminApi, AdminApiError, MAX_PAYROLL_TARGETS, type AdminPage, type AdminPreview, type AdminResult, type AdminSession, type AdminUser, type PayrollScope, type ResetResult } from '../../api/admin';
import { AdminInfoTip } from './AdminInfoTip';
import { AdminResetPanel } from './AdminResetPanel';
import { AdminJudgePanel } from './AdminJudgePanel';
import { useAdminRealtime, type RealtimeMode, type RefreshOutcome, realtimeRefreshFloorMs, realtimePollingMs } from './useAdminRealtime';
import { audienceLabels, describeSelection, filterAdminUsers, filterOptions, groups, matchesAudience, presence, salary, scopeLabel, setupLabels, sortOptions, toggleVisibleIds, type Audience } from './adminUserView';
import './admin-console.css';

const candidates = { READY:'지급 가능', ALREADY_PAID:'기지급', BLOCKED:'차단', NOT_APPROVED:'미승인', NO_APPROVED_SOURCE:'원천 없음', UNKNOWN:'미확인' };
const payments = { PAID:'지급 완료', ALREADY_PAID:'기지급', BLOCKED:'차단', UNKNOWN:'미확인' };
const notifications: Record<string,string> = { NOT_APPLICABLE:'대상 아님', NOT_OPTED_IN:'미동의', NOT_CREATED:'알림 미생성', PENDING:'대기', APP_ACKNOWLEDGED:'앱 수신 확인', OS_PROVIDER_ACCEPTED:'OS 전송 접수', FAILED_OR_UNKNOWN:'실패 또는 미확인', SUPPRESSED:'제외', EXPIRED_UNCONFIRMED:'만료·미확인', UNKNOWN:'미확인' };
const reasons: Record<string,string> = { NOT_APPROVED:'승인 대상 아님', ALREADY_PAID:'이미 지급됨', NO_APPROVED_SOURCE:'승인 원천 없음', SETUP_INCOMPLETE:'최초 설정 필요', SYNC_CONFLICT:'금융 원천 재검증 필요', PREVIEW_EXPIRED:'확인권 만료', SOURCE_CHANGED:'원천 변경', CHECK_UNAVAILABLE:'검산 불가', VERIFY_BEFORE_RETRY:'원장 확인 필요', EVENT_CONFLICT:'원장·이벤트 확인 필요' };
const amount = (v: number | null) => v === null ? '미확인' : new Intl.NumberFormat('ko-KR').format(v)+'원';
const time = (v: string) => new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
const errorText = (e: unknown) => e instanceof AdminApiError ? e.message : '서버 상태를 확인하지 못했어요.';
const authorizationLost = (e: unknown) => e instanceof AdminApiError && [401,403,503].includes(e.status);
type Credentials = { token: string; session: AdminSession };
type Review = { value: AdminPreview; names: Record<string,string>; scope:string };
const seenTime=(v:string|null)=>v&&Number.isFinite(Date.parse(v))?time(v):null;

function Stat({icon,label,value,note,tip}:{icon:ReactNode;label:string;value:number|string;note:string;tip:string}) {
  return <article className="ac-stat"><div className="ac-stat-heading"><span className="ac-title-with-tip">{label}<AdminInfoTip label={label} description={tip}/></span><span className="ac-stat-icon">{icon}</span></div><strong>{value}{typeof value==='number'&&<small>명</small>}</strong><p>{note}</p></article>;
}

type RosterChange = { registeredIncrease:number; newlyOnline:number; observedAt:string };
type RosterObservation = { received:AdminPage; baseline:AdminPage; notice:RosterChange|null };

function detectRosterChange(previous:AdminPage,next:AdminPage):RosterChange|null {
  // 등록 수의 순증가와 접속 관측 변화는 별개다. OFF→ON 전체 관측 재개를 신규 접속으로 세지 않는다.
  const registeredIncrease=Math.max(0,next.registeredUsers-previous.registeredUsers);
  const previousPresence=new Map(previous.users.map(row=>[row.userId,row.presence]));
  const newlyOnline=previous.presenceEnabled&&next.presenceEnabled
    ?next.users.filter(row=>row.presence==='ONLINE'&&previousPresence.get(row.userId)!=='ONLINE').length:0;
  return registeredIncrease||newlyOnline?{registeredIncrease,newlyOnline,observedAt:next.observedAt}:null;
}

function accumulateRosterChange(previous:RosterChange|null,change:RosterChange|null):RosterChange|null {
  if(!change)return previous;
  if(!previous)return change;
  return {
    registeredIncrease:previous.registeredIncrease+change.registeredIncrease,
    newlyOnline:previous.newlyOnline+change.newlyOnline,
    observedAt:change.observedAt,
  };
}

/** 성공한 전체 목록 사이의 관측 변화를 닫기 전까지 누적한다. 실제 접속 이벤트나 즉시 전송을 의미하지 않는다. */
function AdminRosterNotice({page,refreshDisabled,refreshing,onRefresh,onView}:{
  page:AdminPage;refreshDisabled:boolean;refreshing:boolean;onRefresh:()=>void;onView:()=>void;
}) {
  const [observation,setObservation]=useState<RosterObservation>(()=>({received:page,baseline:page,notice:null}));
  if(page!==observation.received){
    const newer=Date.parse(page.observedAt)>Date.parse(observation.baseline.observedAt);
    setObservation({received:page,baseline:newer?page:observation.baseline,
      notice:accumulateRosterChange(observation.notice,newer?detectRosterChange(observation.baseline,page):null)});
  }
  const notice=observation.notice;
  if(!notice)return null;
  return <section className="ac-roster-notice" aria-label="사용자 변화 알림">
    <div className="ac-roster-notice-copy" role="status">
      <span className="ac-roster-notice-icon"><Bell size={19} aria-hidden="true"/></span>
      <div><strong>새로운 가입·접속 소식</strong>
        <p>{[notice.registeredIncrease>0?'등록 인원 증가 합계 '+notice.registeredIncrease+'명':'',
          notice.newlyOnline>0?'접속 중 전환 관측 '+notice.newlyOnline+'건':''].filter(Boolean).join(' · ')}</p>
        <small>최근 변화 {time(notice.observedAt)} · 목록에 이미 반영됐어요. 닫기 전까지 관측된 증가·전환을 누적하며 재접속은 다시 집계해요.</small>
      </div>
    </div>
    <div className="ac-roster-notice-actions">
      <button className="ac-secondary" onClick={onView}>사용자 관리 보기</button>
      <button className="ac-primary" disabled={refreshDisabled} onClick={onRefresh}><RefreshCw size={14} aria-hidden="true"/> {refreshing?'갱신 중':'지금 새로고침'}</button>
      <button className="ac-clear" aria-label="사용자 변화 알림 닫기" onClick={()=>setObservation(old=>({...old,notice:null}))}>닫기</button>
    </div>
  </section>;
}

export default function AdminConsoleLive() {
  const [credentials,setCredentials] = useState<Credentials|null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const loginLock = useRef(false);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loginLock.current || !input.current) return;
    const token=input.current.value.trim();
    input.current.value='';
    loginLock.current=true; setBusy(true); setError('');
    try {
      const session=await adminApi.session(token);
      if(session.expiresAtEpochSeconds <= Date.now()/1000) throw new AdminApiError(503);
      setCredentials({token,session});
    } catch(e) { setError(errorText(e)); }
    finally { loginLock.current=false;setBusy(false); }
  }
  if (!credentials) return <div className="ac-console ac-live-login"><main className="ac-panel ac-live-login-panel">
    <div className="ac-brand"><PaydayLogo variant="symbol" className="ac-brand-symbol" decorative /><div><b>우리WON</b><strong>페이데이</strong></div></div>
    <h1>시연 운영 콘솔</h1><p>승인된 운영자만 사용할 수 있어요. 관리자 전용 자격을 입력해 주세요.</p>
    {window.location.protocol !== 'https:' || window.self !== window.top ? <p role="alert">승인된 HTTPS 주소의 독립 창에서 접속해 주세요.</p> : <form onSubmit={login}>
      <label htmlFor="admin-credential">관리자 자격</label><input id="admin-credential" ref={input} type="password" required pattern="[A-Za-z0-9_-]{43}" autoComplete="off" maxLength={43} disabled={busy}/>
      <button className="ac-primary full" type="submit" disabled={busy}>{busy?'인증 확인 중':'운영자 인증'}</button>
    </form>}
    {error&&<p role="alert">{error}</p>}<small>고객 로그인과 별개이며 자격은 저장하지 않습니다.</small>
  </main></div>;
  return <AdminSessionView credentials={credentials} logout={()=>setCredentials(null)}/>;
}

function AdminSessionView({credentials,logout}:{credentials:Credentials;logout:()=>void}) {
  const [client] = useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0,staleTime:0}}}));
  return <QueryClientProvider client={client}><Console credentials={credentials} logout={logout}/></QueryClientProvider>;
}

function Console({credentials,logout}:{credentials:Credentials;logout:()=>void}) {
  const {token,session}=credentials;
  const [expired,setExpired]=useState(false);
  const [paused,setPaused]=useState(false);
  const [busy,setBusy]=useState<'preview'|'confirm'|null>(null);
  const operation=useRef(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [audience,setAudience]=useState<Audience>('all');
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('all');
  const [sort,setSort]=useState('name');
  const [pageIndex,setPageIndex]=useState(0);
  const [activeSection,setActiveSection]=useState('ac-top');
  const [review,setReview]=useState<Review|null>(null);
  const [history,setHistory]=useState<AdminResult[]>([]);
  const [resetHistory,setResetHistory]=useState<ResetResult[]>([]);
  const [message,setMessage]=useState('');
  const [uncertain,setUncertain]=useState(false);
  const [resetOpen,setResetOpen]=useState(false);
  const [resetBusy,setResetBusy]=useState(false);
  const [resetUnknown,setResetUnknown]=useState(false);
  const [realtimeMode,setRealtimeMode]=useState<RealtimeMode>('off');
  const sseEnabled=import.meta.env.VITE_ADMIN_SSE_ENABLED==='true';
  const queryClient=useQueryClient();
  const query=useQuery({
    queryKey:['admin-users'], queryFn:({signal})=>adminApi.users(token,signal),
    enabled:!expired&&!paused&&!resetOpen,
    retry:false, refetchInterval: q=>!paused&&!expired&&!busy&&!review&&!resetOpen&&!q.state.error?(realtimeMode==='ready'?Math.max(30000,realtimePollingMs(q.state.data?.users.length??0,sseEnabled)):realtimePollingMs(q.state.data?.users.length??0,sseEnabled)):false,
    refetchIntervalInBackground:false,
    refetchOnWindowFocus:q=>!paused&&!expired&&!busy&&!review&&!resetOpen&&!q.state.error,
    refetchOnReconnect:false,
  });
  useEffect(()=>{
    const remaining=Math.max(0,session.expiresAtEpochSeconds*1000-Date.now());
    const timer=window.setTimeout(()=>setExpired(true),Math.min(remaining,2147483647));
    return ()=>window.clearTimeout(timer);
  },[session.expiresAtEpochSeconds]);
  useEffect(()=>{
    if(busy!=='confirm'&&!resetBusy)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[busy,resetBusy]);
  const error=query.error;
  const refreshRealtime=useCallback(async():Promise<RefreshOutcome>=>{
    if(operation.current||document.visibilityState==='hidden')return {kind:'busy'};
    const before=queryClient.getQueryState<AdminPage>(['admin-users']);
    if(!before||before.fetchStatus!=='idle')return {kind:'busy'};
    await queryClient.refetchQueries({queryKey:['admin-users'],exact:true,type:'active'},{cancelRefetch:false});
    const after=queryClient.getQueryState<AdminPage>(['admin-users']);
    if(!after||after.status!=='success')return {kind:'stop'};
    return {kind:'success',minIntervalMs:realtimeRefreshFloorMs(after.data?.users.length??0)};
  },[queryClient]);
  const stopRealtime=useCallback((failure:AdminApiError)=>{
    if(authorizationLost(failure))setExpired(true);
    else setPaused(true);
    setMessage(errorText(failure));
  },[]);
  useAdminRealtime({
    enabled:sseEnabled,
    active:!!query.data&&!expired&&!paused&&!busy&&!review&&!resetOpen&&!uncertain&&!resetUnknown&&!error,
    token,expiresAt:session.expiresAtEpochSeconds,refresh:refreshRealtime,onMode:setRealtimeMode,onStop:stopRealtime,
  });
  const fatal=authorizationLost(error);
  const data=expired||fatal?undefined:query.data;
  const rows=data?.users??[];
  const students=rows.filter(r=>r.role==='STUDENT');
  const check=rows.filter(r=>r.payrollStatus==='CHECK_REQUIRED');
  const paid=rows.filter(r=>r.payrollStatus==='PAID_RECORDED');
  const visible=filterAdminUsers(rows,audience,search,filter,sort,selected);
  const selection=describeSelection(rows,visible,selected);
  const currentSelection=selection.current;
  const pageCount=Math.max(1,Math.ceil(visible.length/50));
  const currentPage=Math.min(pageIndex,pageCount-1);
  const pageRows=visible.slice(currentPage*50,(currentPage+1)*50);
  const visibleIds=pageRows.map(r=>r.userId);
  const pageSelected=visibleIds.filter(id=>currentSelection.includes(id)).length;
  const allVisibleSelected=visibleIds.length>0&&pageSelected===visibleIds.length;
  const wouldExceed=new Set([...selected,...visibleIds]).size>MAX_PAYROLL_TARGETS;
  const selectionInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(selectionInput.current)selectionInput.current.indeterminate=pageSelected>0&&!allVisibleSelected;
  },[pageSelected,allVisibleSelected]);
  const blocked=expired||paused||Boolean(error)||!data||query.isFetching||Boolean(busy)||Boolean(review)||uncertain||resetOpen||resetUnknown;
  const scroll=(id:string)=>{setActiveSection(id);document.getElementById(id)?.scrollIntoView?.({behavior:'smooth',block:'start'});};
  const toggle=(id:string)=>setSelected(old=>old.includes(id)?old.filter(x=>x!==id):old.length<MAX_PAYROLL_TARGETS?[...old,id]:old);
  function selectVisible(){setSelected(old=>toggleVisibleIds(old,visibleIds,MAX_PAYROLL_TARGETS));}
  function clearFilters(){setAudience('all');setSearch('');setFilter('all');setPageIndex(0);}
  const navClass=(id:string)=>'ac-nav'+(activeSection===id?' active':'');
  async function refresh(){
    if(expired||fatal||operation.current)return;
    setPaused(false);
    const latest=await query.refetch();
    if(!latest.isError&&!uncertain&&!resetUnknown)setMessage('');
  }
  async function prepare(input:PayrollScope) {
    if(blocked||operation.current||Date.now()/1000>=session.expiresAtEpochSeconds)return;
    operation.current=true;setBusy('preview');setMessage('');
    try{
      const value=await adminApi.preview(token,input);
      setReview({value,names:Object.fromEntries(rows.map(r=>[r.userId,r.displayName])),scope:scopeLabel(input,'전체 승인 계정')});
    }catch(e){
      if(!(e instanceof AdminApiError&&e.status===409&&e.code==='ADMIN_BATCH_LIMIT')){
        setPaused(true);if(authorizationLost(e))setExpired(true);
      }
      setMessage(errorText(e));
    }
    finally{operation.current=false;setBusy(null);}
  }
  async function pay(){
    if(!review||!review.value.ticket||expired||paused||error||operation.current||uncertain
      ||review.value.expiresAtEpochSeconds<=Date.now()/1000||session.expiresAtEpochSeconds<=Date.now()/1000)return;
    operation.current=true;setBusy('confirm');setMessage('');
    try{
      const value=await adminApi.confirm(token,review.value);
      setHistory(old=>[value,...old].slice(0,20));
      setUncertain(value.results.some(r=>r.state==='UNKNOWN'));
      setMessage('서버 지급 결과를 확인했어요. 고객별 처리 및 알림 상태를 확인해 주세요.');
      setSelected([]);
    }catch(e){
      // 요청 유실은 실패 확정이 아니다. 자동 재전송/재확인 금지.
      setUncertain(true);setPaused(true);if(authorizationLost(e))setExpired(true);
      setMessage('지급 결과를 확인하지 못했어요. 원장과 운영 내역을 확인하기 전 다시 지급하지 마세요. '+errorText(e));
    }finally{
      setReview(null);operation.current=false;setBusy(null);
      if(Date.now()/1000<session.expiresAtEpochSeconds) void query.refetch();
    }
  }
  function all(){void prepare({scope:'ALL',userIds:[]});}
  function one(r:AdminUser){void prepare({scope:'SELECTED',userIds:[r.userId]});}
  const selectedButton=blocked||selection.missing.length>0||!currentSelection.length||!currentSelection.some(id=>check.some(r=>r.userId===id));
  const unknownDisplay=Boolean(error)||paused||expired;
  const refreshDisabled=query.isFetching||expired||fatal||!!busy||!!review||resetOpen;
  const refreshLabel=unknownDisplay?'자동 조회 중지':busy||review||resetOpen?'자동 조회 일시 중단':query.isFetching?'조회 중':
    realtimeMode==='ready'?'실시간 갱신':realtimeMode==='connecting'?'실시간 연결 중 · 자동 조회':
    (realtimePollingMs(rows.length,sseEnabled)/1000)+'초 자동 조회'+(realtimeMode==='fallback'?' · 연결 복구':'');
  if(expired||fatal)return <div className="ac-console ac-live-login"><main className="ac-panel ac-live-login-panel">
    <h1>관리자 인증을 다시 확인해 주세요</h1>
    <p role="alert">{fatal?errorText(error):'운영 인증 또는 행사 시간이 만료됐어요.'}</p>
    {(uncertain||busy==='confirm'||history.length>0||resetUnknown||resetBusy||resetHistory.length>0)&&<p>이전 지급·초기화 결과와 실제 원장을 대조하기 전 다시 실행하지 마세요.</p>}
    <button className="ac-primary full" disabled={!!busy||resetBusy} onClick={logout}>운영자 재인증</button>
  </main></div>;
  return <div className="ac-console">
    <aside className="ac-side" aria-label="관리자 메뉴">
      <div className="ac-brand"><PaydayLogo variant="symbol" className="ac-brand-symbol" decorative /><div><b>우리WON</b><strong>페이데이</strong></div></div>
      <div className="ac-workspace-label"><span className="ac-workspace-dot"/><div><strong>시연 운영</strong><small>관리자 워크스페이스</small></div></div>
      <div className="ac-side-section">운영 관리</div>
      <button className={navClass('ac-top')} aria-current={activeSection==='ac-top'?'location':undefined} onClick={()=>scroll('ac-top')}><LayoutDashboard size={18}/> 운영 현황</button>
      <button className={navClass('ac-judges')} aria-current={activeSection==='ac-judges'?'location':undefined} onClick={()=>scroll('ac-judges')}><Users size={18}/> 심사위원 현황</button>
      <button className={navClass('ac-users')} aria-current={activeSection==='ac-users'?'location':undefined} onClick={()=>scroll('ac-users')}><Users size={18}/> 사용자 관리</button>
      <button className={navClass('ac-payroll')} aria-current={activeSection==='ac-payroll'?'location':undefined} onClick={()=>scroll('ac-payroll')}><Wallet size={18}/> 월급 지급</button>
      <button className={navClass('ac-history')} aria-current={activeSection==='ac-history'?'location':undefined} onClick={()=>scroll('ac-history')}><Activity size={18}/> 운영 내역</button>
      <button className={navClass('ac-reset')} aria-current={activeSection==='ac-reset'?'location':undefined} onClick={()=>scroll('ac-reset')}><Database size={18}/> 시연 초기화</button>
      <div className="ac-side-foot"><ShieldCheck size={19}/><div><b>실제 서버 연동</b><small>승인된 운영자 전용</small></div></div>
    </aside>
    <main className="ac-main" id="ac-top">
      <header className="ac-header"><div className="ac-breadcrumb"><span>워크스페이스</span><span>/</span><strong>시연 운영</strong></div><div className="ac-header-right"><span className={'ac-preview ac-refresh-state '+(unknownDisplay?'stopped':busy||review||resetOpen?'paused':'running')}><i aria-hidden="true"/>{refreshLabel}</span><AdminInfoTip label="데이터 갱신" description="실시간 연결이 승인되면 서버 변경 신호를 모아 목록을 갱신하고 최소 30초 간격으로 정합성을 확인합니다. 연결 장애나 스트림 슬롯 부족 시 기본 5초 또는 인원에 따른 자동 조회로 복귀합니다. 공통 요청 한도 초과·오류·확인창·지급 중에는 멈춥니다. 마지막 성공 자료를 보존하며 월급 지급은 자동 실행하지 않습니다."/><button className="ac-icon-button" aria-label="수동 갱신" disabled={refreshDisabled} onClick={()=>void refresh()}><RefreshCw size={17}/></button><button className="ac-icon-button" aria-label="관리자 로그아웃" disabled={!!busy||resetBusy} onClick={logout}><LogOut size={17}/></button></div></header>
      <div className="ac-page-heading"><div><h1>시연 운영 콘솔</h1><p>모의 DB의 가입자 현황과 승인된 월급 지급을 관리합니다.</p></div><div className="ac-heading-meta"><Clock3 size={14}/>{data?'마지막 성공 · '+time(data.observedAt):'조회 전'}</div></div>
      {(expired||error||paused||uncertain||resetUnknown)&&<div className="ac-live-warning" role="alert">{expired?'행사 인증이 만료됐어요. 다시 인증해 주세요.':error?errorText(error):paused?'자동 조회가 중지됐어요. 수동 갱신으로 확인해 주세요.':''} {data?'표시된 값은 마지막 성공 자료입니다.':''} {uncertain?'미확인 지급 건은 원장·운영 결과를 대조하기 전 재지급하지 마세요.':''} {resetUnknown?'초기화 결과 미확인 · 저널 확인 전 지급과 초기화를 다시 실행하지 마세요.':''}</div>}
      {message&&<p className="ac-live-warning" role="status">{message}</p>}
      {data&&<AdminRosterNotice page={data} refreshing={query.isFetching} refreshDisabled={refreshDisabled}
        onRefresh={()=>void refresh()} onView={()=>scroll('ac-users')}/>}
      <div className="ac-overview">
        <Stat icon={<Users size={19}/>} label="DB 등록 사용자" value={data?.registeredUsers??'—'} note={data?'상세 학생 '+students.length+'명 포함':'조회 전'} tip="전체 DB 등록 수입니다. 학생을 중복 합산하지 않습니다. 상세는 서버가 확인한 활성 모의 가입자와 승인 계정만 표시합니다."/>
        <Stat icon={<Activity size={19}/>} label="현재 접속" value={data?.onlineUsers??'미확인'} note={data?.presenceEnabled?'최근 접속 신호 기준':'관측 OFF 또는 미확인'} tip="전체 DB의 관측 접속 수입니다. 관측 OFF는 0명이 아닙니다."/>
        <Stat icon={<Wallet size={19}/>} label="월급 검산 필요" value={data?check.length:'—'} note="지급 가능은 서버 미리보기에서 확정" tip="CHECK_REQUIRED는 실제 지급 가능 확정이 아닙니다. 설정, 계좌, 금액, 중복을 서버가 검산합니다."/>
        <Stat icon={<Bell size={19}/>} label="알림 동의" value={data?rows.filter(r=>r.salaryNotifications===true).length:'—'} note="조회된 상세 계정 기준" tip="조회된 상세 계정의 수신 동의만 집계합니다. 미동의와 미설정을 구분하며, 실제 알림 전달 결과와는 다릅니다."/>
      </div>
      <AdminJudgePanel page={data} stale={unknownDisplay} onView={()=>{clearFilters();setAudience('real');scroll('ac-users');}}/>
      <section className="ac-hero" id="ac-payroll"><div className="ac-hero-copy"><span className="ac-hero-eyebrow"><Wallet size={16}/> 월급 체험</span><h2>시연 준비 현황</h2><p>검산 필요 {data?check.length:'—'}명 · 지급 기록 {data?paid.length:'—'}명 · 원천 없음 {data?rows.length-check.length-paid.length:'—'}명</p></div><div className="ac-safe"><ShieldCheck size={16}/> 전체 월급 지급은 현재 검색 조건과 무관하게 승인 대상 전체를 검산합니다.</div><button className="ac-primary ac-hero-btn" disabled={blocked||!check.length} onClick={all}>전체 월급 지급 <ArrowRight size={17}/></button></section>
      <div className="ac-workspace ac-live-no-aside">
        <section className="ac-panel ac-users" id="ac-users">
          <div className="ac-panel-head"><div><h2 className="ac-title-with-tip">사용자 관리 <AdminInfoTip label="사용자 관리" description="서버가 모의 원천을 확인한 활성 가입자와 승인 계정의 상태를 표시합니다. 학생도 개별 DB 고객입니다. 조회는 월급 지급 승인이 아니며 실명·이메일·계좌번호를 표시하지 않습니다."/></h2><p>모의 가입자 · 접속 · 급여 · 알림</p></div><span className="ac-time">{data?rows.length+'개 상세 대상':'미확인'}</span></div>
          <div className="ac-tabs" role="group" aria-label="사용자 유형">{(['all','real','student','member'] as const).map(v=><button key={v} className={audience===v?'active':''} aria-pressed={audience===v} onClick={()=>{setAudience(v);setPageIndex(0);}}>{audienceLabels[v]} {data?rows.filter(r=>matchesAudience(r,v)).length:'—'}</button>)}</div>
          <div className="ac-tools ac-live-tools">
            <label className="ac-search"><Search size={17}/><input aria-label="사용자 검색" placeholder="계정·시나리오·유형 검색" value={search} onChange={e=>{setSearch(e.target.value);setPageIndex(0);}}/></label>
            <label className="ac-filter"><span>상태</span><select aria-label="상태 필터" value={filter} onChange={e=>{setFilter(e.target.value);setPageIndex(0);}}>{filterOptions.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
            <label className="ac-filter"><span>정렬</span><select aria-label="사용자 정렬" value={sort} onChange={e=>{setSort(e.target.value);setPageIndex(0);}}>{sortOptions.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
            <button className="ac-secondary" disabled={audience==='all'&&!search&&filter==='all'} onClick={clearFilters}>필터 해제</button>
          </div>
          {data&&<p className="ac-roster-note">등록 {data.registeredUsers}명 중 조회 가능한 모의 고객 {rows.length}명. 미검증·비활성 계정은 상세에서 제외될 수 있어요. 조회 인원 제한과 월급 지급 상한은 별개입니다.</p>}
          {selection.missing.length>0&&data&&<div className="ac-selection-warning" role="alert"><span>선택한 {selection.missing.length}명이 최신 사용자 목록에 없어요. 선택 월급 지급은 대상을 다시 확인하기 전 차단됩니다.</span><button className="ac-secondary" disabled={!!busy||!!review||resetOpen||query.isFetching||!!error} onClick={()=>setSelected(selection.current)}>누락된 선택 해제</button></div>}
          <div className="ac-table-scroll"><table><thead><tr><th><input ref={selectionInput} type="checkbox" aria-label="현재 사용자 페이지 전체 선택" aria-checked={pageSelected>0&&!allVisibleSelected?'mixed':allVisibleSelected} checked={allVisibleSelected} disabled={blocked||!pageRows.length||(!allVisibleSelected&&wouldExceed)} onChange={selectVisible}/></th><th>사용자 / 시나리오</th><th>접속</th><th>알림 동의</th><th>급여 상태</th><th>알림 상태</th><th>작업</th></tr></thead><tbody>
            {pageRows.map(r=><tr key={r.userId} className={currentSelection.includes(r.userId)?'selected':undefined}><td><input type="checkbox" aria-label={r.displayName+' 선택'} checked={currentSelection.includes(r.userId)} disabled={blocked||(selected.length>=MAX_PAYROLL_TARGETS&&!currentSelection.includes(r.userId))} onChange={()=>toggle(r.userId)}/></td><td><div className="ac-person"><span className={'ac-person-icon '+(r.role==='STUDENT'?'student':'')}>{r.role==='STUDENT'?'S':r.displayName.slice(0,1)}</span><div><strong>{r.displayName}</strong><small>{groups[r.role]} · {r.persona??'미확인'}</small><small>{setupLabels[r.setupEvidence]}</small></div></div></td><td><span className={'ac-presence '+r.presence.toLowerCase()}><i/>{presence[r.presence]}</span>{seenTime(r.lastSeenAt)&&<small className="ac-last-seen">최근 신호 {seenTime(r.lastSeenAt)}</small>}</td><td><span className={'ac-consent '+(r.salaryNotifications===true?'on':'')}>{r.salaryNotifications===null?'미설정':r.salaryNotifications?'동의':'미동의'}</span>{r.devicePushRegistered&&<small className="ac-device">기기 등록</small>}</td><td><span className={'ac-status '+(r.payrollStatus==='PAID_RECORDED'?'paid':'waiting')}>{salary[r.payrollStatus]}</span>{r.amountKrw!==null&&<small className="ac-money">{amount(r.amountKrw)}</small>}</td><td>{notifications[r.notificationStatus]}</td><td><button className="ac-mini" disabled={blocked||r.payrollStatus!=='CHECK_REQUIRED'} onClick={()=>one(r)}>월급 지급</button></td></tr>)}
          </tbody></table>{!visible.length&&<div className="ac-empty">{query.isPending?'서버 조회 중…':data?'조건에 맞는 모의 고객이 없어요.':'조회된 데이터가 없어요.'}</div>}</div>
          {data&&pageCount>1&&<nav className="ac-user-pagination" aria-label="사용자 목록 페이지">
            <button className="ac-secondary" disabled={currentPage===0} onClick={()=>setPageIndex(currentPage-1)}>이전 사용자 페이지</button>
            <span aria-live="polite">{currentPage+1} / {pageCount} 페이지 · {currentPage*50+1}~{currentPage*50+pageRows.length}명</span>
            <button className="ac-secondary" disabled={currentPage+1>=pageCount} onClick={()=>setPageIndex(currentPage+1)}>다음 사용자 페이지</button>
          </nav>}
          <div className="ac-table-footer">
            <div className="ac-selection-summary"><span>검색 결과 {visible.length}명 · 현재 {pageRows.length}명 표시 · <b>{selected.length}명 선택</b></span>{selection.hidden>0&&<span className="ac-row-note">필터 밖 선택 {selection.hidden}명 포함</span>}{selection.visibleCount>pageSelected&&<span className="ac-row-note">다른 페이지 선택 {selection.visibleCount-pageSelected}명 포함</span>}{selection.missing.length>0&&<span className="ac-row-note">목록에서 누락 {selection.missing.length}명</span>}<span className="ac-row-note">선택 지급 최대 {MAX_PAYROLL_TARGETS}명 · 조회와 별개</span></div>
            <div className="ac-selection-actions"><button className="ac-secondary" disabled={!selected.length||!!busy||!!review||resetOpen} onClick={()=>setSelected([])}>선택 해제</button><button className="ac-primary" disabled={selectedButton} onClick={()=>void prepare({scope:'SELECTED',userIds:[...selected]})}>선택 월급 지급</button></div>
          </div>
        </section>
      </div>
      <AdminResetPanel token={token} expiresAt={session.expiresAtEpochSeconds} open={resetOpen} disabled={!!busy||!!review||uncertain||expired||query.isFetching} locked={resetUnknown}
        onOpen={()=>{setResetOpen(true);setActiveSection('ac-reset');}} onClose={()=>{setResetOpen(false);void query.refetch();}} onBusy={setResetBusy}
        onSuccess={value=>{setResetHistory(old=>[value,...old].slice(0,20));setMessage(value.results.length+'명 초기화 완료. 각 고객은 다시 로그인해야 해요.');setSelected([]);}}
        onUnknown={id=>{setResetUnknown(true);setMessage('초기화 결과 미확인 · '+id+' · 관리자 저널 확인 전 재실행하지 마세요.');}}
        onAuthLost={()=>setExpired(true)}/>
      <section id="ac-history" className="ac-panel ac-history"><div className="ac-panel-head"><div><h2>운영 내역</h2><p>현재 관리자 세션이 받은 지급·초기화 응답입니다. 전체 감사 이력은 아닙니다.</p></div><span>{history.length+resetHistory.length}건</span></div>{history.length?history.map(h=><div className="ac-live-result" key={h.operationId}><strong>{h.demoDate} · 월급 지급</strong>{h.results.map(r=><div key={r.userId}><span>{rows.find(u=>u.userId===r.userId)?.displayName??r.userId}</span><span>{payments[r.state]} · {amount(r.amountKrw)}{r.reason?' · '+(reasons[r.reason]??r.reason):''} · {notifications[r.notificationStatus]}</span></div>)}</div>):resetHistory.length===0&&<p className="ac-empty">현재 세션의 작업 응답이 없어요.</p>}{resetHistory.map(h=><div className="ac-live-result" key={h.operationId}><strong>{h.businessDate} · 데이터 초기화 · {h.results.length}명</strong><small className="ac-device">작업 번호 {h.operationId}</small>{h.results.map(r=><div key={r.userId}><span>{rows.find(u=>u.userId===r.userId)?.displayName??r.userId}</span><span>초기화 완료 · 재로그인 필요</span></div>)}</div>)}</section>
      {uncertain&&<section className="ac-panel ac-action-card"><h2>미확인 지급 처리</h2><p>수동 갱신과 원장 확인을 마친 운영자만 지급 잠금을 해제하세요. 이 버튼은 지급 요청을 하지 않습니다.</p><button className="ac-secondary" disabled={!!error||paused||expired||query.isFetching} onClick={()=>{setUncertain(false);setMessage('운영자 확인 후 지급 잠금을 해제했어요. 다시 검산부터 진행합니다.');}}>원장 확인 완료 · 잠금 해제</button></section>}
    </main>
    {review&&!expired&&!fatal&&<ReviewDialog review={review} busy={busy==='confirm'} blocked={expired||paused||!!error||uncertain} close={()=>setReview(null)} pay={()=>void pay()}/>}
  </div>;
}

function ReviewDialog({review,busy,blocked,close,pay}:{review:Review;busy:boolean;blocked:boolean;close:()=>void;pay:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [expired,setExpired]=useState(()=>review.value.expiresAtEpochSeconds<=Date.now()/1000);
  const {value,names}=review;
  useEffect(()=>{
    const el=dialog.current;
    if(el&&!el.open)el.showModal();
    const timer=window.setTimeout(()=>setExpired(true),Math.max(0,value.expiresAtEpochSeconds*1000-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[value.expiresAtEpochSeconds]);
  return <dialog ref={dialog} className="ac-modal" aria-labelledby="ac-live-pay-title" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <div className="ac-modal-head"><div><span className="ac-eyebrow">서버 검산 결과 · {value.demoDate}</span><h2 id="ac-live-pay-title">월급 지급 확인</h2></div></div>
    <p className="ac-modal-note"><strong>{review.scope}</strong> · 서버가 지급 가능으로 검산한 고객만 지급합니다. 확인창의 금액과 대상은 자동 갱신으로 바뀌지 않습니다.</p>
    <div className="ac-target-summary"><span>검산 대상 <b>{value.candidates.length}명</b></span><span>지급 가능 <b>{value.eligibleCount}명</b></span><span>이번 지급 제외 <b>{value.candidates.length-value.eligibleCount}명</b></span></div>
    <p className="ac-review-expiry">확인권 유효 시각 · {time(new Date(value.expiresAtEpochSeconds*1000).toISOString())}</p>
    <div className="ac-target-list">{[...value.candidates].sort((a,b)=>Number(b.status==='READY')-Number(a.status==='READY')).map(c=><div key={c.userId} className={c.status==='READY'?'ac-target-ready':'ac-target-blocked'}><span>{names[c.userId]??c.userId}<small className="ac-device">{candidates[c.status]}{c.reason?' · '+(reasons[c.reason]??c.reason):''}</small></span><b>{amount(c.amountKrw)}</b></div>)}</div>
    {expired&&<p role="alert">확인권이 만료됐어요. 닫고 다시 검산해 주세요.</p>}
    <div className="ac-modal-footer"><button className="ac-secondary" disabled={busy} onClick={close}>닫기</button><button className="ac-primary" disabled={busy||blocked||expired||!value.ticket||!value.eligibleCount} onClick={pay}>{busy?'지급 처리 중':value.eligibleCount+'명 월급 지급'}</button></div>
  </dialog>;
}
