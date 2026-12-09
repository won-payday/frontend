import type { AdminPage } from '../../api/admin';
import { Activity, ArrowRight, CheckCircle2, Clock3, QrCode, Users } from 'lucide-react';
import { AdminInfoTip } from './AdminInfoTip';
import { presence, setupLabels } from './adminUserView';

const EXPECTED_JUDGES=4;
const analysisLabels={NOT_RECORDED:'분석 기록 없음',RUNNING:'분석 진행 기록',NEEDS_INPUT:'추가 입력 필요',
  READY:'분석 준비 완료',BLOCKED:'분석 차단',FAILED:'분석 실패',EXPIRED:'분석 만료'} as const;
const stamp=(value:string)=>new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});

export function AdminJudgePanel({page,stale,onView}:{page:AdminPage|undefined;stale:boolean;onView:()=>void}){
  const event=page?.judgeEvent;
  // role만 JUDGE인 고정 승인 계정과 실제 공통 QR 발급 증빙을 구분한다.
  const rows=(page?.users??[]).flatMap(row=>row.role==='JUDGE'&&row.judge?[{...row,judge:row.judge}]:[])
    .sort((a,b)=>a.displayName.localeCompare(b.displayName,'ko')||a.userId.localeCompare(b.userId));
  const incomplete=!!event&&rows.length!==event.registeredAccounts;
  const currentOnline=page?.presenceEnabled?rows.filter(row=>row.presence==='ONLINE').length:null;
  const unobserved=page?.presenceEnabled?rows.filter(row=>row.presence==='UNKNOWN').length:null;
  const completed=rows.filter(row=>row.setupEvidence==='RECORDED_COMPLETE').length;
  const analyzed=rows.filter(row=>row.judge?.analysisStatus==='READY').length;
  return <section className="ac-panel ac-judge-panel" id="ac-judges" aria-labelledby="ac-judge-title">
    <div className="ac-panel-head">
      <div><h2 id="ac-judge-title" className="ac-title-with-tip"><QrCode size={20} aria-hidden="true"/> 심사위원 체험 현황
        <AdminInfoTip label="심사위원 QR" description="공통 QR로 발급된 체험 계정의 서버 기록입니다. 실제 심사위원 신원이나 사람 수와 동일하지 않습니다. 동일 브라우저의 유효 쿠키는 계정을 복구하며 다른 브라우저는 별도 계정일 수 있습니다."/></h2>
        <p>발표용 공통 QR 1개 · 예상 심사위원 {EXPECTED_JUDGES}명</p></div>
      <span className={'ac-status '+(event&&!stale?'ready':'waiting')}>{stale?'마지막 성공 조회':event?'행사 설정 확인':'행사 미확인'}</span>
    </div>
    {!event?<p className="ac-judge-empty" role="status">{page?.judgeEvidenceInvalid
      ?'심사위원 행사 증빙을 확인하지 못했어요. 현황은 미확인으로 표시하고 일반 사용자 관리는 계속 이용할 수 있어요.'
      :'현재 행사 정보가 없어요. 공통 QR 운영이 비활성화되었거나 서버 설정 또는 연결을 확인해야 해요. 발급·접속 수를 0명으로 간주하지 않습니다.'}</p>:<>
      <div className="ac-judge-metrics">
        <div><span><Users size={15}/> 발급 기록</span><strong>{event.registeredAccounts}<small> / {EXPECTED_JUDGES}명 목표</small></strong></div>
        <div><span><Activity size={15}/> 현재 접속</span><strong>{currentOnline===null?'미확인':currentOnline+'명'}</strong>{unobserved!==null&&<small className="ac-judge-unobserved">미관측 {unobserved}명</small>}</div>
        <div><span><CheckCircle2 size={15}/> 최초 설정 완료</span><strong>{completed}명</strong></div>
        <div><span><CheckCircle2 size={15}/> AI 분석 준비 완료</span><strong>{analyzed}명</strong></div>
      </div>
      <div className="ac-judge-meta"><span><Clock3 size={14}/> 행사 기간 {stamp(event.startsAt)} ~ {stamp(event.endsAt)}</span><span>서버 발급 한도 {event.maxAccounts}계정 · 확인된 상세 {rows.length}계정</span></div>
      {incomplete&&<p className="ac-judge-warning" role="status">발급 기록과 확인된 상세 수가 달라요. 비활성·미검증 계정 또는 조회 중 변동이 있을 수 있습니다. 접속·설정·분석 수는 확인된 상세만 집계합니다.</p>}
      {event.registeredAccounts>EXPECTED_JUDGES&&<p className="ac-judge-warning" role="status">발급 기록이 예상 인원을 초과했어요. 중복 브라우저·접근 자격 및 운영 설정을 확인해 주세요.</p>}
      {event.maxAccounts<EXPECTED_JUDGES&&<p className="ac-judge-warning" role="status">서버 발급 한도가 예상 심사위원 수보다 적어요.</p>}
      <div className="ac-judge-rows">
        {rows.map(row=><article className="ac-judge-row" key={row.userId} aria-label={row.displayName+' 체험 현황'}>
          <div className="ac-judge-person"><span className="ac-judge-avatar"><Users size={19} aria-hidden="true"/></span>
            <div><strong>{row.displayName}</strong><small>공통 QR · {row.persona} · 등록 {stamp(row.judge.registeredAt)}</small></div>
            <span className={'ac-presence '+(page?.presenceEnabled?row.presence.toLowerCase():'unknown')}><i/>{page?.presenceEnabled?presence[row.presence]:'미확인'}</span>
          </div>
          <dl className="ac-judge-detail"><div><dt>최초 설정</dt><dd>{setupLabels[row.setupEvidence]}</dd></div>
            <div><dt>최근 분석 기록</dt><dd>{analysisLabels[row.judge.analysisStatus]}</dd></div>
            <div><dt>계획 확정 기록</dt><dd>{row.judge.confirmedPlan?'확정 기록 있음':'기록 없음'}</dd></div>
            <div><dt>마지막 접속 신호</dt><dd>{page?.presenceEnabled&&row.lastSeenAt?stamp(row.lastSeenAt):'미확인'}</dd></div></dl>
        </article>)}
        {!rows.length&&<p className="ac-judge-empty">확인된 공통 QR 체험 계정이 아직 없어요.</p>}
      </div>
      <div className="ac-judge-footer"><small>성공한 전체 목록의 관측치 · 등록은 DB 가입 시각, 접속은 heartbeat 기준입니다. 분석 기록은 실모델 사용량 또는 지급 승인을 뜻하지 않습니다.</small>
        <button className="ac-secondary" onClick={onView}>사용자 관리 보기 <ArrowRight size={15}/></button></div>
    </>}
  </section>;
}
