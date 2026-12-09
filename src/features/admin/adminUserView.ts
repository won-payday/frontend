import type { AdminUser, PayrollScope } from '../../api/admin';

export const groups = { JUDGE:'심사위원', PRESENTER:'발표자', RESERVE:'예비', MEMBER:'일반 가입', STUDENT:'학생' };
export const presence = { ONLINE:'접속 중', RECENT:'최근 접속', OFFLINE:'미접속 추정', UNKNOWN:'미확인' };
export const salary = { CHECK_REQUIRED:'검산 필요', PAID_RECORDED:'지급 기록 확인', NO_APPROVED_SOURCE:'승인 원천 없음' };
export const setupLabels = { RECORDED_COMPLETE:'설정 완료 기록', RECORDED_INCOMPLETE:'설정 미완료 기록', NOT_RECORDED:'설정 기록 없음', UNKNOWN:'설정 미확인' };
export type Audience='all'|'student'|'real'|'member';
export const audienceLabels:Record<Audience,string>={all:'전체 모의 가입자',real:'심사·발표 등',student:'학생 가입자',member:'일반 가입자'};
export function matchesAudience(r:AdminUser,audience:Audience){
  return audience==='all'||(audience==='student'?r.role==='STUDENT':
    audience==='member'?r.role==='MEMBER':r.role!=='STUDENT'&&r.role!=='MEMBER');
}
// 1회 조회에 최대 50행씩 요청한다. 5페이지 초과 시 페이지 수에 맞춰 폴링을 완화한다.
export const rosterRefreshMs=(count:number)=>Math.max(5000,Math.ceil(count/50)*1000);
export const filterOptions = [
  ['all','모든 상태'],['online','접속 중'],['recent','최근 접속'],['offline','미접속 추정'],['unknown','접속 미확인'],
  ['check','급여 검산 필요'],['paid','급여 지급 기록'],['no-source','급여 원천 없음'],
  ['consent','알림 동의'],['no-consent','알림 미동의'],['unset-consent','알림 미설정'],['selected','선택한 계정'],
] as const;
export const sortOptions=[['name','이름순'],['presence','접속 상태순'],['payroll','급여 상태순']] as const;
const presenceRank={ONLINE:0,RECENT:1,OFFLINE:2,UNKNOWN:3};
const payrollRank={CHECK_REQUIRED:0,PAID_RECORDED:1,NO_APPROVED_SOURCE:2};

function matches(r:AdminUser,filter:string,chosen:Set<string>):boolean {
  switch(filter){
    case 'all':return true;
    case 'online':return r.presence==='ONLINE';
    case 'recent':return r.presence==='RECENT';
    case 'offline':return r.presence==='OFFLINE';
    case 'unknown':return r.presence==='UNKNOWN';
    case 'check':return r.payrollStatus==='CHECK_REQUIRED';
    case 'paid':return r.payrollStatus==='PAID_RECORDED';
    case 'no-source':return r.payrollStatus==='NO_APPROVED_SOURCE';
    case 'consent':return r.salaryNotifications===true;
    case 'no-consent':return r.salaryNotifications===false;
    case 'unset-consent':return r.salaryNotifications===null;
    case 'selected':return chosen.has(r.userId);
    default:return false;
  }
}

/** 조회된 서버 값만 사용. 금융 계산 또는 승인 판단을 수행하지 않는다. */
export function filterAdminUsers(rows:readonly AdminUser[],audience:Audience,search:string,filter:string,sort:string,selected:readonly string[]){
  const query=search.trim().toLowerCase(),chosen=new Set(selected);
  return rows.filter(r=>matchesAudience(r,audience)&&matches(r,filter,chosen)
    &&[r.displayName,r.userId,r.persona,groups[r.role]].join(' ').toLowerCase().includes(query))
    .sort((a,b)=>(sort==='presence'?presenceRank[a.presence]-presenceRank[b.presence]:sort==='payroll'?payrollRank[a.payrollStatus]-payrollRank[b.payrollStatus]:0)
      ||a.displayName.localeCompare(b.displayName,'ko')||a.userId.localeCompare(b.userId,'en',{numeric:true}));
}
export function describeSelection(rows:readonly AdminUser[],visible:readonly AdminUser[],selected:readonly string[]){
  const live=new Set(rows.map(r=>r.userId)),shown=new Set(visible.map(r=>r.userId));
  const current=selected.filter(id=>live.has(id));
  return {current,missing:selected.filter(id=>!live.has(id)),hidden:current.filter(id=>!shown.has(id)).length,visibleCount:current.filter(id=>shown.has(id)).length};
}
export function toggleVisibleIds(selected:string[],visible:readonly string[],limit=50){
  if(!visible.length)return selected;
  if(visible.every(id=>selected.includes(id)))return selected.filter(id=>!visible.includes(id));
  const next=[...new Set([...selected,...visible])];
  return next.length>limit?selected:next;
}
export function scopeLabel(input:PayrollScope,allLabel:string){
  return input.scope==='ALL'?allLabel:input.userIds.length===1?'개인 1명':'선택 '+input.userIds.length+'명';
}
