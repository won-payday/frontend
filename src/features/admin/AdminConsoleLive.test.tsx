// @vitest-environment-options {"url":"https://admin.example.invalid/admin"}
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { adminApi, AdminApiError, type AdminUser, type AdminPage, type AdminPreview } from '../../api/admin';
import AdminConsoleLive from './AdminConsoleLive';
import { focusManager } from '@tanstack/react-query';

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
afterEach(()=>vi.restoreAllMocks());

async function login(){
  render(<AdminConsoleLive/>);
  fireEvent.change(screen.getByLabelText('관리자 자격'),{target:{value:token}});
  fireEvent.click(screen.getByRole('button',{name:'운영자 인증'}));
  await screen.findByText('STUONE');
}
it('shows real server students and unknown presence, not preview records; preview and confirm are separate',async()=>{
  await login();
  expect(screen.getByText('상세 승인 학생 1명 포함')).toBeInTheDocument();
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
  expect(screen.getByRole('button',{name:'공지 보내기 · 미연동'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'선택 계정 초기화 · 미연동'})).toBeDisabled();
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
