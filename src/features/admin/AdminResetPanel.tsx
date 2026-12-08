import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Database, ShieldCheck } from 'lucide-react';
import { adminApi, AdminApiError, type PayrollScope, type ResetPreview, type ResetResult, type ResetRow } from '../../api/admin';
import { AdminInfoTip } from './AdminInfoTip';

const labels:Record<ResetRow['status'],string>={READY:'초기화 가능',NO_ACCOUNT:'계정 없음',NO_BASELINE:'최초 원본 미등록',IDENTITY_CHANGED:'계정 식별 불일치',INACTIVE_ACCOUNT:'비활성 계정',BASELINE_DATE_MISMATCH:'기준일 불일치',SCHEMA_CHANGED:'스키마 변경',WORK_UNRESOLVED:'진행 중·미확정 작업'};
const isExpired=(deadline:number)=>Date.now()/1000>=deadline;
const errorText=(error:unknown)=>error instanceof AdminApiError&&error.status===503
  ?'초기화 유지보수 모드 또는 백업 승인을 확인해 주세요. 현재 초기화할 수 없어요.'
  :error instanceof AdminApiError?error.message:'서버 상태를 확인하지 못했어요.';
type Props={token:string;expiresAt:number;open:boolean;disabled:boolean;locked:boolean;onOpen:()=>void;onClose:()=>void;onBusy:(busy:boolean)=>void;onSuccess:(result:ResetResult)=>void;onUnknown:(operationId:string)=>void;onAuthLost:()=>void};

export function AdminResetPanel(props:Props){
  return <section id="ac-reset" className="ac-panel ac-history">
    <div className="ac-panel-head"><div><h2 className="ac-title-with-tip"><Database size={18}/> 시연 데이터 초기화 <AdminInfoTip label="시연 초기화" description="학생 여부와 무관하게 최초 검증 원본이 등록된 모든 모의 고객이 대상입니다. 고객 계정·비밀번호·공통 상품은 보존합니다. 초기화 전 기록을 별도 보관하고 선택 전체를 한 트랜잭션에서 복원합니다."/></h2><p>개인·선택·전체 계정의 최초 금융 데이터 복원</p></div>
      {!props.open&&<button className="ac-secondary" disabled={props.disabled||props.locked} onClick={props.onOpen}>초기화 대상 조회</button>}
    </div>
    {!props.open?<div className="ac-reset-note"><div className="ac-safe"><ShieldCheck size={16}/> 유지보수 승인 및 원본·백업 확인이 필요합니다. 공유 DB 전체 삭제는 제공하지 않습니다.</div>{props.locked&&<p role="alert">초기화 결과가 미확인 상태입니다. 저널 확인 전 다시 실행하지 마세요.</p>}</div>:<ResetWorkspace {...props}/>}
  </section>;
}
function ResetWorkspace({token,expiresAt,locked,onClose,onBusy,onSuccess,onUnknown,onAuthLost}:Props){
  const [cursor,setCursor]=useState<string|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [search,setSearch]=useState('');
  const [review,setReview]=useState<ResetPreview|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [result,setResult]=useState<ResetResult|null>(null);
  const op=useRef(false);
  const query=useQuery({queryKey:['admin-reset-roster',cursor],queryFn:({signal})=>adminApi.resetUsers(token,cursor,signal),
    retry:false,gcTime:0,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const rows=query.data?.users??[];
  const visible=rows.filter(r=>[r.displayName,r.userId,labels[r.status]].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const blocked=locked||busy||!!review||query.isFetching||!!query.error||!query.data;
  const hasNext=query.data?.nextCursor;
  const readyVisible=visible.filter(r=>r.status==='READY');
  const selectAllWouldExceed=new Set([...selected,...readyVisible.map(r=>r.userId)]).size>50;
  function selectVisible(){
    const ids=readyVisible.map(r=>r.userId);
    setSelected(old=>ids.every(id=>old.includes(id))?old.filter(id=>!ids.includes(id)):new Set([...old,...ids]).size>50?old:[...new Set([...old,...ids])]);
  }
  async function prepare(input:PayrollScope){
    if(blocked||op.current||isExpired(expiresAt))return;
    op.current=true;setBusy(true);onBusy(true);setMessage('');
    try{
      const value=await adminApi.resetPreview(token,input);
      setReview(value);
    }catch(e){
      if(e instanceof AdminApiError&&[401,403].includes(e.status))onAuthLost();
      setMessage(errorText(e));
    }finally{op.current=false;setBusy(false);onBusy(false);}
  }
  async function confirm(confirmation:string){
    if(!review||!review.ticket||confirmation!=='초기화'||locked||op.current
      ||isExpired(expiresAt)||isExpired(review.expiresAtEpochSeconds))return;
    op.current=true;setBusy(true);onBusy(true);setMessage('');
    try{
      const value=await adminApi.resetConfirm(token,review,confirmation);
      setResult(value);setSelected([]);onSuccess(value);
      setMessage(value.results.length+'명 초기화 완료. 해당 고객은 다시 로그인해야 해요.');
      await query.refetch();
    }catch(e){
      // 응답 유실은 실패 확정이 아니다. 현재 세션에서 추가 초기화 금지.
      setMessage('초기화 결과 미확인 · 작업 번호 '+review.operationId+' · 관리자 저널 확인 전 재실행 금지. '+errorText(e));
      onUnknown(review.operationId);
      if(e instanceof AdminApiError&&[401,403].includes(e.status))onAuthLost();
    }finally{setReview(null);op.current=false;setBusy(false);onBusy(false);}
  }
  const authLost=query.error instanceof AdminApiError&&[401,403].includes(query.error.status);
  return <div className="ac-reset-body">
    <div className="ac-reset-note"><div className="ac-safe"><ShieldCheck size={16}/> 로그인 계정 유지 · 금융/설정/분석/실행 원본 복원 · 이전 세션 무효화</div>
      <p>선택 최대 50명, 전체 최대 100명. 차단 대상이 하나라도 있으면 확인권이 발급되지 않습니다.</p>
      {query.data&&<p>등록 고객 {query.data.registeredUsers}명 · 복원 기준일 {query.data.businessDate}</p>}
      {query.isPending&&<p role="status">초기화 가능 여부 조회 중…</p>}
      {query.error&&<p role="alert">{errorText(query.error)}</p>}
      {message&&<p className="ac-live-warning" role="status">{message}</p>}
      {authLost&&<button className="ac-secondary" onClick={onAuthLost}>운영자 재인증</button>}
    </div>
    {!authLost&&query.data&&<>
      <div className="ac-tools"><label className="ac-search"><input aria-label="초기화 대상 검색" placeholder="현재 페이지 계정 검색" value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="ac-secondary" disabled={busy||!!review} onClick={()=>void query.refetch()}>대상 갱신</button></div>
      <div className="ac-table-scroll"><table><thead><tr><th><input type="checkbox" aria-label="초기화 가능 대상 선택" checked={readyVisible.length>0&&readyVisible.every(r=>selected.includes(r.userId))} disabled={blocked||!readyVisible.length||selectAllWouldExceed} onChange={selectVisible}/></th><th>등록 계정</th><th>최초 원본 기준일</th><th>초기화 상태</th><th>작업</th></tr></thead><tbody>
        {visible.map(r=><tr key={r.userId}><td><input type="checkbox" aria-label={r.displayName+' 초기화 선택'} disabled={blocked||r.status!=='READY'||(selected.length>=50&&!selected.includes(r.userId))} checked={selected.includes(r.userId)} onChange={()=>setSelected(old=>old.includes(r.userId)?old.filter(x=>x!==r.userId):[...old,r.userId])}/></td><td><strong>{r.displayName}</strong><small className="ac-device">{r.userId}</small></td><td>{r.baselineDate??'미등록'}</td><td><span className={'ac-status '+(r.status==='READY'?'ready':'waiting')}>{labels[r.status]}</span></td><td><button className="ac-danger" disabled={blocked||r.status!=='READY'} onClick={()=>void prepare({scope:'SELECTED',userIds:[r.userId]})}>개인 초기화</button></td></tr>)}
      </tbody></table>{!visible.length&&<p className="ac-empty">표시할 계정이 없어요.</p>}</div>
      <div className="ac-table-footer"><div className="ac-selection-summary"><span>{selected.length}명 선택</span><button className="ac-clear" disabled={blocked||!selected.length} onClick={()=>setSelected([])}>선택 해제</button><button className="ac-secondary" disabled={blocked||cursor===null} onClick={()=>{setCursor(null);setSearch('');}}>첫 페이지</button><button className="ac-secondary" disabled={blocked||!hasNext} onClick={()=>{setCursor(hasNext??null);setSearch('');}}>다음 페이지</button></div><div className="ac-selection-actions"><button className="ac-danger" disabled={blocked||!selected.length} onClick={()=>void prepare({scope:'SELECTED',userIds:selected})}>선택 초기화</button><button className="ac-danger" disabled={blocked||query.data.registeredUsers===0||query.data.registeredUsers>100} onClick={()=>void prepare({scope:'ALL',userIds:[]})}>전체 초기화</button></div></div>
    </>}
    <div className="ac-reset-note"><button className="ac-secondary" disabled={busy||!!review} onClick={onClose}>초기화 관리 닫기</button>{query.error&&!authLost&&<button className="ac-secondary" disabled={query.isFetching} onClick={()=>void query.refetch()}>다시 조회</button>}</div>
    {result&&<div className="ac-live-result"><strong>최근 초기화 결과 · {result.operationId}</strong>{result.results.map(r=><div key={r.userId}><span>{r.userId}</span><span>초기화 완료 · 세대 {r.generation}</span></div>)}</div>}
    {review&&<ResetDialog review={review} busy={busy} locked={locked} expiresAt={expiresAt} onClose={()=>setReview(null)} onConfirm={value=>void confirm(value)}/>}
  </div>;
}
function ResetDialog({review,busy,locked,expiresAt,onClose,onConfirm}:{review:ResetPreview;busy:boolean;locked:boolean;expiresAt:number;onClose:()=>void;onConfirm:(value:string)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState('');
  const expiry=Math.min(expiresAt,review.expiresAtEpochSeconds);
  const [expired,setExpired]=useState(()=>isExpired(expiry));
  useEffect(()=>{
    const el=dialog.current;
    if(el&&!el.open)el.showModal();
    const timer=window.setTimeout(()=>setExpired(true),Math.max(0,expiry*1000-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[expiry]);
  return <dialog ref={dialog} className="ac-modal" aria-labelledby="ac-reset-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <div className="ac-modal-head"><div><span className="ac-eyebrow">서버 초기화 검산 · {review.businessDate}</span><h2 id="ac-reset-title">시연 데이터 초기화 확인</h2></div></div>
    <p className="ac-modal-note">선택 고객의 최초 금융·설정·분석·실행 상태를 복원합니다. 로그인 계정과 공통 상품은 유지하며 이전 인증은 만료됩니다. 하나라도 차단이면 전체 배치를 실행하지 않습니다.</p>
    <div className="ac-target-summary"><span>대상 <b>{review.candidates.length}명</b></span><span>가능 <b>{review.eligibleCount}명</b></span></div>
    <div className="ac-target-list">{review.candidates.map(r=><div key={r.userId}><span>{r.displayName}<small className="ac-device">{r.baselineDate??'원본 미등록'}</small></span><b>{labels[r.status]}</b></div>)}</div>
    {!review.ticket&&<p role="alert">초기화할 수 없는 계정이 있어 전체 실행이 차단됐어요.</p>}
    {expired&&<p role="alert">확인권이 만료됐어요. 다시 검산해 주세요.</p>}
    <label className="ac-confirm">확인하려면 '초기화'를 입력하세요.<input aria-label="초기화 확인 문구" value={text} disabled={busy} onChange={e=>setText(e.target.value)}/></label>
    <div className="ac-modal-footer"><button className="ac-secondary" disabled={busy} onClick={onClose}>취소</button><button className="ac-danger" disabled={busy||locked||expired||!review.ticket||text!=='초기화'} onClick={()=>onConfirm(text)}>{busy?'초기화 처리 중':review.candidates.length+'명 초기화 확정'}</button></div>
  </dialog>;
}
