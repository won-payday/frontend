// @vitest-environment-options {"url":"https://admin.example.invalid/admin"}
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { adminApi, AdminApiError, type AdminUser, type AdminPage, type AdminPreview, type ResetRow, type ResetPreview } from '../../api/admin';
import AdminConsoleLive from './AdminConsoleLive';
import { focusManager } from '@tanstack/react-query';
import * as realtime from '../../api/adminRealtime';

const token='T'.repeat(43);
const user:AdminUser={userId:'user_1',displayName:'STUONE',role:'STUDENT',persona:'P01',accountActive:true,presence:'UNKNOWN',lastSeenAt:null,setupEvidence:'RECORDED_COMPLETE',salaryNotifications:null,devicePushRegistered:false,payrollStatus:'CHECK_REQUIRED',amountKrw:3200000,notificationStatus:'NOT_APPLICABLE'};
const page:AdminPage={registeredUsers:13,onlineUsers:null,presenceEnabled:false,observedAt:'2026-12-09T07:00:00+09:00',nextCursor:null,users:[user]};
const operationId='d2719b49-68f0-4b2b-bdd2-283046283b7c';
const offer=():AdminPreview=>({operationId,demoDate:'2026-12-09',expiresAtEpochSeconds:Math.floor(Date.now()/1000)+120,candidates:[{userId:'user_1',role:'STUDENT',persona:'P01',status:'READY',reason:null,amountKrw:3200000}],eligibleCount:1,ticket:'synthetic-ticket'});
beforeEach(()=>{
  vi.spyOn(adminApi,'session').mockResolvedValue({authenticated:true,expiresAtEpochSeconds:Math.floor(Date.now()/1000)+3600});
  vi.spyOn(adminApi,'users').mockResolvedValue(page);
  vi.spyOn(adminApi,'preview').mockImplementation(async()=>offer());
  vi.spyOn(adminApi,'confirm').mockResolvedValue({operationId,demoDate:'2026-12-09',results:[{userId:'user_1',state:'PAID',reason:null,amountKrw:3200000,salaryId:'synthetic',creditedAt:'2026-12-09T07:01:00+09:00',notificationStatus:'NOT_OPTED_IN'}]});
  if(!HTMLDialogElement.prototype.showModal)Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.setAttribute('open','');}});
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs();});

async function login(){
  render(<AdminConsoleLive/>);
  fireEvent.change(screen.getByLabelText('관리자 자격'),{target:{value:token}});
  fireEvent.click(screen.getByRole('button',{name:'운영자 인증'}));
  await screen.findByText('STUONE');
}
it('shows real server students and unknown presence, not preview records; preview and confirm are separate',async()=>{
  await login();
  expect(screen.getByText('상세 학생 1명 포함')).toBeInTheDocument();
  expect(screen.getByText('학생 · P01')).toBeInTheDocument();
  expect(screen.getByText('미설정')).toBeInTheDocument();
  expect(screen.getByText('검산 필요',{selector:'span.ac-status'})).toBeInTheDocument();
  expect(screen.queryByText('심사위원 01')).not.toBeInTheDocument();
  const row=screen.getByRole('row',{name:/STUONE/});
  fireEvent.click(within(row).getByRole('button',{name:'월급 지급'}));
  const dialog=await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_1']});
  expect(adminApi.confirm).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button',{name:'1명 월급 지급'}));
  await screen.findByText(/서버 지급 결과를 확인했어요/);
  expect(adminApi.confirm).toHaveBeenCalledTimes(1);
  expect(adminApi.users).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('실시간 공지')).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'초기화 대상 조회'})).toBeInTheDocument();
});
it('keeps a last successful snapshot on a 429 and stops writes',async()=>{
  await login();
  vi.mocked(adminApi.users).mockRejectedValue(new AdminApiError(429));
  await waitFor(()=>expect(screen.getByRole('button',{name:'수동 갱신'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await screen.findByText(/요청 한도에 도달했어요/);
  expect(screen.getByText('STUONE')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'전체 월급 지급'})).toBeDisabled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});
it('blocks another payment after response loss until operator checks the ledger',async()=>{
  await login();
  vi.mocked(adminApi.confirm).mockRejectedValue(new AdminApiError(0));
  fireEvent.click(screen.getByRole('button',{name:'전체 월급 지급'}));
  const dialog=await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenCalledWith(token,{scope:'ALL',userIds:[]});
  fireEvent.click(within(dialog).getByRole('button',{name:'1명 월급 지급'}));
  await screen.findByText(/지급 결과를 확인하지 못했어요/);
  expect(screen.getByRole('button',{name:'전체 월급 지급'})).toBeDisabled();
  expect(adminApi.confirm).toHaveBeenCalledTimes(1);
});

it('automatically refreshes the active administrator tab without another click',async()=>{
  focusManager.setFocused(true);
  try {
    await login();
    const latest={...page,registeredUsers:14,observedAt:'2026-12-09T07:00:05+09:00'};
    vi.mocked(adminApi.users).mockResolvedValue(latest);
    await waitFor(()=>expect(adminApi.users).toHaveBeenCalledTimes(2),{timeout:9000});
    await waitFor(()=>expect(screen.getByText('14',{selector:'strong'})).toBeInTheDocument());
    expect(adminApi.preview).not.toHaveBeenCalled();
    expect(adminApi.confirm).not.toHaveBeenCalled();
  } finally { focusManager.setFocused(undefined); }
},15000);
it('hides previously displayed private account details after administrator authorization is rejected',async()=>{
  await login();
  vi.mocked(adminApi.users).mockRejectedValue(new AdminApiError(401));
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await screen.findByRole('heading',{name:'관리자 인증을 다시 확인해 주세요'});
  expect(screen.queryByText('STUONE')).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'전체 월급 지급'})).not.toBeInTheDocument();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

const resetRow:ResetRow={userId:'user_2',displayName:'NORMAL01',status:'READY',baselineDate:'2026-12-09',generation:0};
const unavailableRow:ResetRow={userId:'user_3',displayName:'NORMAL02',status:'NO_BASELINE',baselineDate:null,generation:null};
const resetOffer=(rows:ResetRow[],ticket:string|null):ResetPreview=>({operationId,businessDate:'2026-12-09',expiresAtEpochSeconds:Math.floor(Date.now()/1000)+120,candidates:rows,eligibleCount:rows.filter(r=>r.status==='READY').length,ticket});
function mockReset(){
  vi.spyOn(adminApi,'resetUsers').mockResolvedValue({registeredUsers:2,businessDate:'2026-12-09',nextCursor:null,users:[resetRow,unavailableRow]});
  vi.spyOn(adminApi,'resetPreview').mockResolvedValue(resetOffer([resetRow],'synthetic-reset-ticket'));
  vi.spyOn(adminApi,'resetConfirm').mockResolvedValue({operationId,businessDate:'2026-12-09',results:[{userId:'user_2',generation:1,state:'RESET'}]});
}
it('allows an ordinary registered customer reset only after explicit confirmation',async()=>{
  mockReset();await login();
  fireEvent.click(screen.getByRole('button',{name:'초기화 대상 조회'}));
  const row=await screen.findByRole('row',{name:/NORMAL01/});
  fireEvent.click(within(row).getByRole('button',{name:'개인 초기화'}));
  const dialog=await screen.findByRole('dialog');
  expect(adminApi.resetPreview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_2']});
  const button=within(dialog).getByRole('button',{name:'1명 초기화 확정'});
  expect(button).toBeDisabled();
  expect(adminApi.resetConfirm).not.toHaveBeenCalled();
  fireEvent.change(within(dialog).getByLabelText('초기화 확인 문구'),{target:{value:'초기화'}});
  fireEvent.click(button);
  await screen.findByText(/1명 초기화 완료. 해당 고객은 다시 로그인해야 해요/);
  expect(adminApi.resetConfirm).toHaveBeenCalledWith(token,expect.objectContaining({ticket:'synthetic-reset-ticket'}),'초기화');
});
it('does not silently omit unregistered baseline accounts from an all reset',async()=>{
  mockReset();vi.mocked(adminApi.resetPreview).mockResolvedValue(resetOffer([resetRow,unavailableRow],null));await login();
  fireEvent.click(screen.getByRole('button',{name:'초기화 대상 조회'}));
  await screen.findByText('NORMAL02');
  fireEvent.click(screen.getByRole('button',{name:'전체 초기화'}));
  const dialog=await screen.findByRole('dialog');
  expect(adminApi.resetPreview).toHaveBeenCalledWith(token,{scope:'ALL',userIds:[]});
  expect(within(dialog).getByText('최초 원본 미등록')).toBeInTheDocument();
  expect(within(dialog).getByLabelText('초기화 확인 문구')).toBeDisabled();
  expect(within(dialog).getByRole('button',{name:'2명 초기화 확정'})).toBeDisabled();
  expect(adminApi.resetConfirm).not.toHaveBeenCalled();
});
it('passes selected reset customers explicitly and locks after response loss',async()=>{
  mockReset();vi.mocked(adminApi.resetConfirm).mockRejectedValue(new AdminApiError(0));await login();
  fireEvent.click(screen.getByRole('button',{name:'초기화 대상 조회'}));
  await screen.findByText('NORMAL01');
  fireEvent.click(screen.getByLabelText('NORMAL01 초기화 선택'));
  fireEvent.click(screen.getByRole('button',{name:'선택 초기화'}));
  const dialog=await screen.findByRole('dialog');
  expect(adminApi.resetPreview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_2']});
  fireEvent.change(within(dialog).getByLabelText('초기화 확인 문구'),{target:{value:'초기화'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'1명 초기화 확정'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'전체 초기화'})).toBeDisabled());
  expect(adminApi.resetConfirm).toHaveBeenCalledTimes(1);
});

const judge:AdminUser={...user,userId:'user_2',displayName:'JUDGE02',role:'JUDGE',persona:'P02',presence:'ONLINE',salaryNotifications:false};
it('retains selected IDs through type, search and sorting changes',async()=>{
  vi.mocked(adminApi.users).mockResolvedValue({...page,users:[user,judge]});
  vi.mocked(adminApi.preview).mockImplementation(async()=>{const value=offer();return {...value,eligibleCount:2,candidates:[...value.candidates,{...value.candidates[0],userId:'user_2',role:'JUDGE',persona:'P02'}]};});
  await login();
  fireEvent.click(screen.getByLabelText('STUONE 선택'));
  fireEvent.click(screen.getByRole('button',{name:/심사·발표 등/}));
  expect(screen.getByText('필터 밖 선택 1명 포함')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('JUDGE02 선택'));
  fireEvent.change(screen.getByLabelText('사용자 정렬'),{target:{value:'presence'}});
  fireEvent.change(screen.getByLabelText('사용자 검색'),{target:{value:'JUDGE02'}});
  fireEvent.click(screen.getByRole('button',{name:'선택 월급 지급'}));
  await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_1','user_2']});
  expect(adminApi.confirm).not.toHaveBeenCalled();
});
it('blocks a selected payment when a refreshed roster loses a selected account',async()=>{
  vi.mocked(adminApi.users).mockResolvedValue({...page,users:[user,judge]});
  await login();
  fireEvent.click(screen.getByLabelText('STUONE 선택'));
  fireEvent.click(screen.getByLabelText('JUDGE02 선택'));
  vi.mocked(adminApi.users).mockResolvedValue({...page,users:[user]});
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await screen.findByText(/선택한 1명이 최신 사용자 목록에 없어요/);
  expect(screen.getByRole('button',{name:'선택 월급 지급'})).toBeDisabled();
  expect(adminApi.preview).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'누락된 선택 해제'}));
  fireEvent.click(screen.getByRole('button',{name:'선택 월급 지급'}));
  await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_1']});
});
it('treats unknown presence and unset consent separately, and navigation does not request a payment',async()=>{
  vi.mocked(adminApi.users).mockResolvedValue({...page,users:[user,judge]});
  await login();
  fireEvent.click(within(screen.getByRole('complementary',{name:'관리자 메뉴'})).getByRole('button',{name:'월급 지급'}));
  expect(adminApi.preview).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('상태 필터'),{target:{value:'unknown'}});
  expect(screen.getByRole('row',{name:/STUONE/})).toBeInTheDocument();
  expect(screen.queryByRole('row',{name:/JUDGE02/})).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('상태 필터'),{target:{value:'no-consent'}});
  expect(screen.getByRole('row',{name:/JUDGE02/})).toBeInTheDocument();
  expect(screen.queryByRole('row',{name:/STUONE/})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'전체 월급 지급'}));
  await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenCalledWith(token,{scope:'ALL',userIds:[]});
});

it('keeps reset selections on other pages and previews the exact requested IDs',async()=>{
  mockReset();
  const next:ResetRow={...resetRow,userId:'user_4',displayName:'NORMAL04'};
  vi.mocked(adminApi.resetUsers).mockImplementation(async(_token,cursor)=>({
    registeredUsers:2,businessDate:'2026-12-09',nextCursor:cursor===null?'user_2':null,users:cursor===null?[resetRow]:[next],
  }));
  vi.mocked(adminApi.resetPreview).mockResolvedValue(resetOffer([resetRow,next],'synthetic-reset-ticket'));
  await login();
  fireEvent.click(screen.getByRole('button',{name:'초기화 대상 조회'}));
  await screen.findByText('NORMAL01');
  fireEvent.click(screen.getByLabelText('NORMAL01 초기화 선택'));
  fireEvent.click(screen.getByRole('button',{name:'다음 페이지'}));
  await screen.findByText('NORMAL04');
  expect(screen.getByText('다른 페이지·필터 밖 1명 포함')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('NORMAL04 초기화 선택'));
  fireEvent.click(screen.getByRole('button',{name:'이전 페이지'}));
  await screen.findByText('NORMAL01');
  expect(screen.getByLabelText('NORMAL01 초기화 선택')).toBeChecked();
  fireEvent.click(screen.getByRole('button',{name:'선택 초기화'}));
  const dialog=await screen.findByRole('dialog');
  expect(within(dialog).getByText('선택 2명')).toBeInTheDocument();
  expect(adminApi.resetPreview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_2','user_4']});
  expect(adminApi.resetConfirm).not.toHaveBeenCalled();
});
it('requires an explicit selection change when a reset target becomes blocked',async()=>{
  mockReset();await login();
  fireEvent.click(screen.getByRole('button',{name:'초기화 대상 조회'}));
  await screen.findByText('NORMAL01');
  fireEvent.click(screen.getByLabelText('NORMAL01 초기화 선택'));
  vi.mocked(adminApi.resetUsers).mockResolvedValue({registeredUsers:2,businessDate:'2026-12-09',nextCursor:null,users:[{...resetRow,status:'WORK_UNRESOLVED'},unavailableRow]});
  fireEvent.click(screen.getByRole('button',{name:'대상 갱신'}));
  await screen.findByText(/선택 계정 1명이 초기화 차단 상태로 바뀌었어요/);
  expect(screen.getByRole('button',{name:'선택 초기화'})).toBeDisabled();
  expect(adminApi.resetPreview).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'차단된 선택 해제'}));
  expect(screen.getByLabelText('NORMAL01 초기화 선택')).not.toBeChecked();
});
it('keeps the successful reset result in this operator session after closing its roster',async()=>{
  mockReset();await login();
  fireEvent.click(screen.getByRole('button',{name:'초기화 대상 조회'}));
  const row=await screen.findByRole('row',{name:/NORMAL01/});
  fireEvent.click(within(row).getByRole('button',{name:'개인 초기화'}));
  const dialog=await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('초기화 확인 문구'),{target:{value:'초기화'}});
  fireEvent.click(within(dialog).getByRole('button',{name:'1명 초기화 확정'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'초기화 관리 닫기'})).toBeEnabled());
  expect(adminApi.users).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button',{name:'초기화 관리 닫기'}));
  expect(await screen.findByText('2026-12-09 · 데이터 초기화 · 1명')).toBeInTheDocument();
  expect(screen.getByText('초기화 완료 · 재로그인 필요')).toBeInTheDocument();
});

it('shows ordinary mock members across pages, retains selections and keeps payment approval separate',async()=>{
  const members:AdminUser[]=Array.from({length:51},(_,i)=>({...user,userId:'user_'+(i+2),
    displayName:'ZZMEM'+String(i+1).padStart(2,'0'),role:'MEMBER',persona:'P02',
    payrollStatus:'NO_APPROVED_SOURCE',amountKrw:null}));
  vi.mocked(adminApi.users).mockResolvedValue({...page,registeredUsers:54,users:[user,...members]});
  await login();
  expect(screen.getByRole('button',{name:'일반 가입자 51'})).toBeInTheDocument();
  expect(screen.getByText('전체 모의 가입자 52')).toBeInTheDocument();
  expect(screen.queryByText('ZZMEM51')).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('STUONE 선택'));
  fireEvent.click(screen.getByRole('button',{name:'다음 사용자 페이지'}));
  const last=screen.getByRole('row',{name:/ZZMEM51/});
  expect(within(last).getByText('일반 가입 · P02')).toBeInTheDocument();
  expect(within(last).getByRole('button',{name:'월급 지급'})).toBeDisabled();
  expect(screen.getByText('다른 페이지 선택 1명 포함')).toBeInTheDocument();
  fireEvent.click(within(last).getByLabelText('ZZMEM51 선택'));
  fireEvent.click(screen.getByRole('button',{name:'일반 가입자 51'}));
  expect(screen.getByText('필터 밖 선택 1명 포함')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('사용자 검색'),{target:{value:'ZZMEM51'}});
  expect(screen.getByLabelText('ZZMEM51 선택')).toBeChecked();
  expect(screen.queryByRole('button',{name:'다음 사용자 페이지'})).not.toBeInTheDocument();
  vi.mocked(adminApi.preview).mockImplementation(async()=>{const value=offer();return {...value,candidates:[
    ...value.candidates,{userId:'user_52',role:'UNVERIFIED',persona:null,status:'NOT_APPROVED',reason:'NOT_APPROVED',amountKrw:null}
  ]};});
  fireEvent.click(screen.getByRole('button',{name:'선택 월급 지급'}));
  const dialog=await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenCalledWith(token,{scope:'SELECTED',userIds:['user_1','user_52']});
  expect(within(dialog).getByText(/승인 대상 아님/)).toBeInTheDocument();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});
it('allows at most 100 selected payment targets across three 50-row pages',async()=>{
  const users:AdminUser[]=[user,...Array.from({length:101},(_,i)=>({...user,userId:'user_'+(i+2),displayName:'ZZ'+String(i+1).padStart(3,'0')}))];
  vi.mocked(adminApi.users).mockResolvedValue({...page,registeredUsers:102,users});
  await login();
  fireEvent.click(screen.getByLabelText('현재 사용자 페이지 전체 선택'));
  expect(screen.getByText('50명 선택')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'다음 사용자 페이지'}));
  fireEvent.click(screen.getByLabelText('현재 사용자 페이지 전체 선택'));
  expect(screen.getByText('100명 선택')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'다음 사용자 페이지'}));
  expect(screen.getByLabelText('ZZ101 선택')).toBeDisabled();
  expect(screen.getByLabelText('현재 사용자 페이지 전체 선택')).toBeDisabled();
  expect(adminApi.preview).not.toHaveBeenCalled();
});

it('announces increased registration and newly observed online accounts only after a successful refresh',async()=>{
  const initial={...page,presenceEnabled:true,onlineUsers:0,users:[{...user,presence:'OFFLINE' as const}]};
  vi.mocked(adminApi.users).mockResolvedValue(initial);
  await login();
  expect(screen.queryByText('새로운 가입·접속 소식')).not.toBeInTheDocument();
  const joined:AdminUser={...user,userId:'user_2',displayName:'MEMBER02',role:'MEMBER',persona:'P02',
    presence:'ONLINE',payrollStatus:'NO_APPROVED_SOURCE',amountKrw:null};
  const latest:AdminPage={...initial,registeredUsers:14,onlineUsers:2,observedAt:'2026-12-09T07:00:05+09:00',
    users:[{...user,presence:'ONLINE'},joined]};
  vi.mocked(adminApi.users).mockResolvedValue(latest);
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  const notice=await screen.findByRole('region',{name:'사용자 변화 알림'});
  expect(within(notice).getByText('등록 인원 증가 합계 1명 · 접속 중 전환 관측 2건')).toBeInTheDocument();
  expect(screen.getByText('MEMBER02')).toBeInTheDocument();
  const refresh=within(notice).getByRole('button',{name:'지금 새로고침'});
  await waitFor(()=>expect(refresh).toBeEnabled());
  fireEvent.click(refresh);
  await waitFor(()=>expect(adminApi.users).toHaveBeenCalledTimes(3));
  await waitFor(()=>expect(refresh).toBeEnabled());
  fireEvent.click(within(notice).getByRole('button',{name:'사용자 변화 알림 닫기'}));
  expect(screen.queryByRole('region',{name:'사용자 변화 알림'})).not.toBeInTheDocument();
  vi.mocked(adminApi.users).mockResolvedValue({...latest,observedAt:'2026-12-09T07:00:10+09:00'});
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await waitFor(()=>expect(adminApi.users).toHaveBeenCalledTimes(4));
  await waitFor(()=>expect(screen.getByRole('button',{name:'수동 갱신'})).toBeEnabled());
  expect(screen.queryByRole('region',{name:'사용자 변화 알림'})).not.toBeInTheDocument();
  expect(adminApi.preview).not.toHaveBeenCalled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});
it('does not announce a false online event on first observation, presence enable or failed refresh',async()=>{
  await login();
  expect(screen.queryByRole('region',{name:'사용자 변화 알림'})).not.toBeInTheDocument();
  vi.mocked(adminApi.users).mockResolvedValue({...page,presenceEnabled:true,onlineUsers:1,
    observedAt:'2026-12-09T07:00:05+09:00',users:[{...user,presence:'ONLINE'}]});
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await screen.findByText('접속 중',{selector:'span.ac-presence'});
  expect(screen.queryByRole('region',{name:'사용자 변화 알림'})).not.toBeInTheDocument();
  vi.mocked(adminApi.users).mockRejectedValue(new AdminApiError(429));
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await screen.findByText(/요청 한도에 도달했어요/);
  expect(screen.queryByRole('region',{name:'사용자 변화 알림'})).not.toBeInTheDocument();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('accumulates observed changes until dismissed, counting reconnections as transitions rather than unique people',async()=>{
  const initial:AdminPage={...page,presenceEnabled:true,onlineUsers:0,users:[{...user,presence:'OFFLINE'}]};
  vi.mocked(adminApi.users).mockResolvedValue(initial);
  await login();
  const refreshTo=async(next:AdminPage)=>{
    vi.mocked(adminApi.users).mockResolvedValue(next);
    const button=screen.getByRole('button',{name:'수동 갱신'});
    await waitFor(()=>expect(button).toBeEnabled());
    const calls=vi.mocked(adminApi.users).mock.calls.length;
    fireEvent.click(button);
    await waitFor(()=>expect(adminApi.users).toHaveBeenCalledTimes(calls+1));
    await waitFor(()=>expect(button).toBeEnabled());
  };
  const first:AdminPage={...initial,registeredUsers:14,onlineUsers:1,
    observedAt:'2026-12-09T07:00:05+09:00',users:[{...user,presence:'ONLINE'}]};
  await refreshTo(first);
  const notice=await screen.findByRole('region',{name:'사용자 변화 알림'});
  expect(within(notice).getByText('등록 인원 증가 합계 1명 · 접속 중 전환 관측 1건')).toBeInTheDocument();
  // 이전 관측 또는 같은 관측의 재수신은 중복 집계하지 않는다.
  await refreshTo({...first,registeredUsers:15});
  expect(within(notice).getByText('등록 인원 증가 합계 1명 · 접속 중 전환 관측 1건')).toBeInTheDocument();
  await refreshTo({...initial,registeredUsers:12,observedAt:'2026-12-09T07:00:10+09:00'});
  expect(within(notice).getByText('등록 인원 증가 합계 1명 · 접속 중 전환 관측 1건')).toBeInTheDocument();
  await refreshTo({...first,registeredUsers:14,observedAt:'2026-12-09T07:00:15+09:00'});
  expect(within(notice).getByText('등록 인원 증가 합계 3명 · 접속 중 전환 관측 2건')).toBeInTheDocument();
  fireEvent.click(within(notice).getByRole('button',{name:'사용자 변화 알림 닫기'}));
  expect(screen.queryByRole('region',{name:'사용자 변화 알림'})).not.toBeInTheDocument();
  await refreshTo({...first,registeredUsers:15,observedAt:'2026-12-09T07:00:20+09:00'});
  const fresh=await screen.findByRole('region',{name:'사용자 변화 알림'});
  expect(within(fresh).getByText('등록 인원 증가 합계 1명')).toBeInTheDocument();
  expect(adminApi.preview).not.toHaveBeenCalled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('shows only current common QR judge evidence, event counts, status and four-account target',async()=>{
  const event={registeredAccounts:3,maxAccounts:4,startsAt:'2026-12-09T06:50:00+09:00',endsAt:'2026-12-09T08:00:00+09:00'};
  const detail={registeredAt:'2026-12-09T06:59:00+09:00',analysisStatus:'READY' as const,confirmedPlan:true};
  const common:AdminUser={...user,userId:'user_11',displayName:'심사위원01',role:'JUDGE',persona:'P03',
    presence:'ONLINE',judge:detail,payrollStatus:'NO_APPROVED_SOURCE',amountKrw:null};
  const other:AdminUser={...user,userId:'user_12',displayName:'FIXEDJUDGE',role:'JUDGE'};
  const second:AdminUser={...common,userId:'user_13',displayName:'심사위원02',presence:'UNKNOWN',
    setupEvidence:'NOT_RECORDED',judge:{...detail,analysisStatus:'RUNNING',confirmedPlan:false}};
  vi.mocked(adminApi.users).mockResolvedValue({...page,presenceEnabled:true,onlineUsers:1,judgeEvent:event,users:[user,common,other,second]});
  await login();
  const region=screen.getByRole('region',{name:/심사위원 체험 현황/});
  expect(within(region).getByText('발표용 공통 QR 1개 · 예상 심사위원 4명')).toBeInTheDocument();
  expect(within(region).getByText(/발급 기록과 확인된 상세 수가 달라요/)).toBeInTheDocument();
  const first=within(region).getByRole('article',{name:'심사위원01 체험 현황'});
  expect(within(first).getByText('접속 중')).toBeInTheDocument();
  expect(within(first).getByText('분석 준비 완료')).toBeInTheDocument();
  expect(within(first).getByText('확정 기록 있음')).toBeInTheDocument();
  const secondCard=within(region).getByRole('article',{name:'심사위원02 체험 현황'});
  expect(within(secondCard).getByText('미확인',{selector:'span.ac-presence'})).toBeInTheDocument();
  expect(within(region).getByText('미관측 1명')).toBeInTheDocument();
  expect(within(region).queryByText('FIXEDJUDGE')).not.toBeInTheDocument();
  fireEvent.click(within(region).getByRole('button',{name:'사용자 관리 보기'}));
  expect(adminApi.preview).not.toHaveBeenCalled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});
it('does not invent judge counts when event information is missing or presence is disabled',async()=>{
  await login();
  const region=screen.getByRole('region',{name:/심사위원 체험 현황/});
  expect(within(region).getByText(/현재 행사 정보가 없어요/)).toBeInTheDocument();
  const event={registeredAccounts:0,maxAccounts:4,startsAt:'2026-12-09T06:50:00+09:00',endsAt:'2026-12-09T08:00:00+09:00'};
  vi.mocked(adminApi.users).mockResolvedValue({...page,judgeEvent:event,observedAt:'2026-12-09T07:00:05+09:00'});
  fireEvent.click(screen.getByRole('button',{name:'수동 갱신'}));
  await within(region).findByText('확인된 공통 QR 체험 계정이 아직 없어요.');
  expect(within(region).getByText('미확인')).toBeInTheDocument();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('keeps the administrator session and individual preview usable after the ALL batch limit',async()=>{
  vi.mocked(adminApi.preview).mockRejectedValueOnce(new AdminApiError(409,'ADMIN_BATCH_LIMIT'));
  await login();
  fireEvent.click(screen.getByRole('button',{name:/전체 월급 지급/}));
  await screen.findByText('전체 승인 대상이 100명을 초과했어요. 100명 이하씩 선택해 월급을 지급해 주세요.');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('관리자 자격')).not.toBeInTheDocument();
  const row=screen.getByRole('row',{name:/STUONE/});
  const single=within(row).getByRole('button',{name:'월급 지급'});
  await waitFor(()=>expect(single).toBeEnabled());
  fireEvent.click(single);
  await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenLastCalledWith(token,{scope:'SELECTED',userIds:['user_1']});
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('keeps ordinary roster and selected payroll available when only judge evidence is unconfirmed',async()=>{
  vi.mocked(adminApi.users).mockResolvedValue({...page,judgeEvent:null,judgeEvidenceInvalid:true});
  await login();
  const region=screen.getByRole('region',{name:/심사위원 체험 현황/});
  expect(within(region).getByText(/심사위원 행사 증빙을 확인하지 못했어요/)).toBeInTheDocument();
  expect(within(region).queryByText('발급 기록')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('관리자 자격')).not.toBeInTheDocument();
  const single=within(screen.getByRole('row',{name:/STUONE/})).getByRole('button',{name:'월급 지급'});
  await waitFor(()=>expect(single).toBeEnabled());
  fireEvent.click(single);
  await screen.findByRole('dialog');
  expect(adminApi.preview).toHaveBeenLastCalledWith(token,{scope:'SELECTED',userIds:['user_1']});
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('coalesces SSE bursts, keeps one in-flight GET with a trailing refresh, and pauses for payment review',async()=>{
  vi.stubEnv('VITE_ADMIN_SSE_ENABLED','true');
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  let deliver:(event:realtime.AdminStreamEvent)=>void=()=>{};
  let signal:AbortSignal|undefined;
  const stream=vi.spyOn(realtime,'streamAdminEvents').mockImplementation((_token,abort,onEvent)=>{
    deliver=onEvent;signal=abort;
    return new Promise(resolve=>{
      if(abort.aborted)resolve('retry');
      else abort.addEventListener('abort',()=>resolve('retry'),{once:true});
    });
  });
  await login();
  await waitFor(()=>expect(stream).toHaveBeenCalledTimes(1));
  expect(screen.queryByText('실시간 갱신')).not.toBeInTheDocument();
  act(()=>deliver('ready'));
  await screen.findByText('실시간 갱신');
  expect(adminApi.users).toHaveBeenCalledTimes(2);

  let finish:(value:AdminPage)=>void=()=>{};
  const delayed=new Promise<AdminPage>(resolve=>{finish=resolve;});
  vi.mocked(adminApi.users).mockImplementationOnce(()=>delayed);
  act(()=>{for(let i=0;i<20;i++)deliver('invalidate');});
  await waitFor(()=>expect(adminApi.users).toHaveBeenCalledTimes(3),{timeout:3000});
  act(()=>{for(let i=0;i<20;i++)deliver('invalidate');});
  expect(adminApi.users).toHaveBeenCalledTimes(3);
  const changed={...page,registeredUsers:14,observedAt:'2026-12-09T07:00:05+09:00'};
  vi.mocked(adminApi.users).mockResolvedValue(changed);
  await act(async()=>finish(changed));
  await screen.findByRole('region',{name:'사용자 변화 알림'});
  await waitFor(()=>expect(adminApi.users).toHaveBeenCalledTimes(4),{timeout:3500});
  await screen.findByText('실시간 갱신');
  expect(adminApi.preview).not.toHaveBeenCalled();
  expect(adminApi.confirm).not.toHaveBeenCalled();

  fireEvent.click(within(screen.getByRole('row',{name:/STUONE/})).getByRole('button',{name:'월급 지급'}));
  await screen.findByRole('dialog');
  await waitFor(()=>expect(signal?.aborted).toBe(true));
  expect(adminApi.preview).toHaveBeenLastCalledWith(token,{scope:'SELECTED',userIds:['user_1']});
  expect(adminApi.confirm).not.toHaveBeenCalled();
},12000);

it('keeps polling and ordinary user management when the SSE endpoint is unsupported',async()=>{
  vi.stubEnv('VITE_ADMIN_SSE_ENABLED','true');
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  const stream=vi.spyOn(realtime,'streamAdminEvents').mockResolvedValue('unsupported');
  await login();
  await screen.findByText('5초 자동 조회 · 연결 복구');
  expect(stream).toHaveBeenCalledTimes(1);
  expect(within(screen.getByRole('row',{name:/STUONE/})).getByRole('button',{name:'월급 지급'})).toBeEnabled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('stops automatic refresh and financial actions on SSE rate-limit failure instead of reconnecting repeatedly',async()=>{
  vi.stubEnv('VITE_ADMIN_SSE_ENABLED','true');
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  const stream=vi.spyOn(realtime,'streamAdminEvents').mockRejectedValue(new AdminApiError(429));
  await login();
  await screen.findByText('자동 조회 중지');
  expect(stream).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button',{name:'전체 월급 지급'})).toBeDisabled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('recovers quietly from explicit stream capacity with a slower 300-row fallback and preserves financial approval',async()=>{
  vi.stubEnv('VITE_ADMIN_SSE_ENABLED','true');
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  const stream=vi.spyOn(realtime,'streamAdminEvents').mockResolvedValue('capacity');
  const rows:AdminUser[]=[user,...Array.from({length:299},(_,index)=>({
    ...user,userId:'user_'+(index+2),displayName:'ZZ'+String(index+2).padStart(3,'0'),
    role:'MEMBER' as const,payrollStatus:'NO_APPROVED_SOURCE' as const,amountKrw:null,
  }))];
  vi.mocked(adminApi.users).mockResolvedValue({...page,registeredUsers:300,users:rows});
  await login();
  await screen.findByText('9초 자동 조회 · 연결 복구');
  expect(stream).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('자동 조회 중지')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('관리자 자격')).not.toBeInTheDocument();
  expect(within(screen.getByRole('row',{name:/STUONE/})).getByRole('button',{name:'월급 지급'})).toBeEnabled();
  expect(adminApi.preview).not.toHaveBeenCalled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});

it('stops on actual roster 429 after an SSE signal without retry or automatic writes',async()=>{
  vi.stubEnv('VITE_ADMIN_SSE_ENABLED','true');
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  let deliver:(event:realtime.AdminStreamEvent)=>void=()=>{};
  let signal:AbortSignal|undefined;
  const stream=vi.spyOn(realtime,'streamAdminEvents').mockImplementation((_token,abort,onEvent)=>{
    deliver=onEvent;signal=abort;
    return new Promise(resolve=>abort.addEventListener('abort',()=>resolve('retry'),{once:true}));
  });
  await login();
  await waitFor(()=>expect(stream).toHaveBeenCalledTimes(1));
  vi.mocked(adminApi.users).mockRejectedValueOnce(new AdminApiError(429));
  act(()=>deliver('ready'));
  await screen.findByText('자동 조회 중지');
  await waitFor(()=>expect(signal?.aborted).toBe(true));
  expect(adminApi.users).toHaveBeenCalledTimes(2);
  expect(stream).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button',{name:'전체 월급 지급'})).toBeDisabled();
  expect(adminApi.preview).not.toHaveBeenCalled();
  expect(adminApi.confirm).not.toHaveBeenCalled();
});
