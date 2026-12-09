// @vitest-environment-options {"url":"https://admin.example.invalid/admin"}
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminApi, AdminApiError } from './admin';

const token='A'.repeat(43);
const base={registeredUsers:12,onlineUsers:null,presenceEnabled:false,observedAt:'2026-12-09T07:00:00+09:00',nextCursor:null,users:[]};
const operationId='d2719b49-68f0-4b2b-bdd2-283046283b7c';
const ready={userId:'user_1',role:'STUDENT',persona:'P01',status:'READY',reason:null,amountKrw:3200000};
const candidate={operationId,demoDate:'2026-12-09',expiresAtEpochSeconds:Math.floor(Date.now()/1000)+120,candidates:[ready],eligibleCount:1,ticket:'synthetic-test-ticket'};
const wrap=(data:unknown)=>new Response(JSON.stringify({success:true,data,error:null}),{status:200});
const mockUser=(id:number|string)=>({userId:'user_'+id,displayName:'MOCK'+id,role:'MEMBER',persona:'P02',
  accountActive:true,presence:'UNKNOWN',lastSeenAt:null,setupEvidence:'NOT_RECORDED',salaryNotifications:null,
  devicePushRegistered:false,payrollStatus:'NO_APPROVED_SOURCE',amountKrw:null,notificationStatus:'NOT_APPLICABLE'});
const roster=(start:number,end:number,total:number,cursor:string|null)=>({...base,registeredUsers:total,nextCursor:cursor,
  users:Array.from({length:end-start+1},(_,i)=>mockUser(start+i))});
afterEach(()=>vi.unstubAllGlobals());

describe('administrator transport',()=>{
  it('uses only same-origin administrator authorization with no customer cookies, caching or redirects',async()=>{
    const fetchMock=vi.fn().mockResolvedValue(wrap(base));
    vi.stubGlobal('fetch',fetchMock);
    const data=await adminApi.users(token);
    expect(data.onlineUsers).toBeNull();
    const [url,init]=fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://admin.example.invalid/api/v1/internal/admin/users?size=50');
    expect(init).toMatchObject({method:'GET',credentials:'omit',cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+token,'X-Payday-Admin':'1'}});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('reads all 251 server rows across six pages without applying the payroll limit',async()=>{
    const fetchMock=vi.fn();
    for(let start=1;start<=251;start+=50){
      const end=Math.min(251,start+49);
      fetchMock.mockResolvedValueOnce(wrap(roster(start,end,260,end<251?'user_'+end:null)));
    }
    vi.stubGlobal('fetch',fetchMock);
    const data=await adminApi.users(token);
    expect(data.registeredUsers).toBe(260);
    expect(data.users.map(u=>u.userId)).toEqual(Array.from({length:251},(_,i)=>'user_'+(i+1)));
    expect(data.nextCursor).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(String(fetchMock.mock.calls[5][0])).toContain('cursor=user_250');
  });
  it('rejects repeated IDs, invalid cursors and an incomplete nonfinal page',async()=>{
    const fetchMock=vi.fn()
      .mockResolvedValueOnce(wrap(roster(1,50,100,'user_50')))
      .mockResolvedValueOnce(wrap(roster(50,99,100,null)))
      .mockResolvedValueOnce(wrap(roster(1,50,100,'user_49')))
      .mockResolvedValueOnce(wrap(roster(1,2,100,'user_2')));
    vi.stubGlobal('fetch',fetchMock);
    for(let i=0;i<3;i++)await expect(adminApi.users(token)).rejects.toMatchObject({status:0});
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it('does not round bigint user IDs or publish partial rows if a later page fails',async()=>{
    const large=[mockUser('9007199254740992'),mockUser('9007199254740993')];
    const fetchMock=vi.fn()
      .mockResolvedValueOnce(wrap({...base,users:large}))
      .mockResolvedValueOnce(wrap(roster(1,50,100,'user_50')))
      .mockResolvedValueOnce(new Response('rate limited',{status:429}));
    vi.stubGlobal('fetch',fetchMock);
    expect((await adminApi.users(token)).users.map(u=>u.userId)).toEqual(large.map(u=>u.userId));
    await expect(adminApi.users(token)).rejects.toMatchObject({status:429});
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('preserves the 100 customer selected payroll ceiling without a server request',async()=>{
    const fetchMock=vi.fn();
    vi.stubGlobal('fetch',fetchMock);
    await expect(adminApi.preview(token,{scope:'SELECTED',userIds:Array.from({length:101},(_,i)=>'user_'+(i+1))}))
      .rejects.toMatchObject({status:400});
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('posts only the server-issued confirmation ticket, never a client financial amount',async()=>{
    const fetchMock=vi.fn().mockResolvedValueOnce(wrap(candidate)).mockResolvedValueOnce(wrap({operationId,demoDate:'2026-12-09',results:[{userId:'user_1',state:'PAID',reason:null,amountKrw:3200000,salaryId:'synthetic',creditedAt:'2026-12-09T07:01:00+09:00',notificationStatus:'PENDING'}]}));
    vi.stubGlobal('fetch',fetchMock);
    const preview=await adminApi.preview(token,{scope:'ALL',userIds:[]});
    const result=await adminApi.confirm(token,preview);
    expect(result.results[0].state).toBe('PAID');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({scope:'ALL',userIds:[]});
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ticket:'synthetic-test-ticket'});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('rejects inconsistent READY or a malformed response before any confirm',async()=>{
    const fetchMock=vi.fn().mockResolvedValue(wrap({...candidate,eligibleCount:0}));
    vi.stubGlobal('fetch',fetchMock);
    await expect(adminApi.preview(token,{scope:'SELECTED',userIds:['user_1']})).rejects.toBeInstanceOf(AdminApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('does not auto retry a gateway non-JSON 429 or failed confirm',async()=>{
    const fetchMock=vi.fn().mockResolvedValueOnce(new Response('rate limited',{status:429})).mockRejectedValueOnce(new Error('network'));
    vi.stubGlobal('fetch',fetchMock);
    await expect(adminApi.users(token)).rejects.toMatchObject({status:429});
    await expect(adminApi.confirm(token,{...candidate,candidates:[{...ready,status:'READY'}]})).rejects.toMatchObject({status:0});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

it('preserves the common QR event and judge details across all roster pages, without inferring identities from IDs',async()=>{
  const event={registeredAccounts:1,maxAccounts:4,startsAt:'2026-12-09T06:50:00+09:00',endsAt:'2026-12-09T08:00:00+09:00'};
  const judge={...mockUser(51),role:'JUDGE',displayName:'심사위원01',judge:{registeredAt:'2026-12-09T06:59:00+09:00',analysisStatus:'READY',confirmedPlan:true}};
  const fetchMock=vi.fn()
    .mockResolvedValueOnce(wrap({...roster(1,50,51,'user_50'),judgeEvent:event}))
    .mockResolvedValueOnce(wrap({...base,registeredUsers:51,users:[judge],judgeEvent:null}));
  vi.stubGlobal('fetch',fetchMock);
  const value=await adminApi.users(token);
  expect(value.judgeEvent).toEqual(event);
  expect(value.users[50].judge).toEqual(judge.judge);
  expect(value.users[0].judge).toBeUndefined();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it('isolates malformed or inconsistent judge evidence without discarding valid roster and payroll fields',async()=>{
  const event={registeredAccounts:1,maxAccounts:4,startsAt:'2026-12-09T06:50:00+09:00',endsAt:'2026-12-09T08:00:00+09:00'};
  const detail={registeredAt:'2026-12-09T06:59:00+09:00',analysisStatus:'READY',confirmedPlan:false};
  const judge={...mockUser(2),displayName:'심사위원01',role:'JUDGE',judge:detail};
  const student={...mockUser(1),role:'STUDENT',payrollStatus:'CHECK_REQUIRED',amountKrw:3200000};
  const cases=[
    {...base,judgeEvent:event,users:[{...student,judge:detail},judge]},
    {...base,judgeEvent:null,users:[student,judge]},
    {...base,judgeEvent:event,users:[student,{...judge,judge:{...detail,registeredAt:event.endsAt}}]},
    {...base,judgeEvent:{...event,maxAccounts:0},users:[student,judge]},
    {...base,judgeEvent:event,users:[student,{...judge,judge:{...detail,analysisStatus:'INVALID'}}]},
  ];
  const fetchMock=vi.fn();
  for(const data of cases)fetchMock.mockResolvedValueOnce(wrap(data));
  vi.stubGlobal('fetch',fetchMock);
  for(const data of cases){
    const result=await adminApi.users(token);
    expect(result.judgeEvent).toBeNull();
    expect(result.judgeEvidenceInvalid).toBe(true);
    expect(result.users.map(({judge,...u})=>{expect(judge).toBeNull();return u;}))
      .toEqual(data.users.map(u=>{const {judge,...rest}=u as typeof student&{judge?:unknown};void judge;return rest;}));
    expect(result.users[0].payrollStatus).toBe('CHECK_REQUIRED');
    expect(result.users[0].amountKrw).toBe(3200000);
  }
});
it('discards all judge evidence if a subsequent page has an out-of-window detail but retains full keyset roster',async()=>{
  const event={registeredAccounts:2,maxAccounts:4,startsAt:'2026-12-09T06:50:00+09:00',endsAt:'2026-12-09T08:00:00+09:00'};
  const judge=(id:number,registeredAt:string)=>({...mockUser(id),role:'JUDGE',displayName:'심사위원01',judge:{registeredAt,analysisStatus:'READY',confirmedPlan:true}});
  const first=roster(1,50,51,'user_50');
  first.users[0]=judge(1,event.startsAt);
  const fetchMock=vi.fn().mockResolvedValueOnce(wrap({...first,judgeEvent:event}))
    .mockResolvedValueOnce(wrap({...base,registeredUsers:51,users:[judge(51,event.endsAt)],judgeEvent:null}));
  vi.stubGlobal('fetch',fetchMock);
  const result=await adminApi.users(token);
  expect(result.users).toHaveLength(51);
  expect(result.users.every(u=>u.judge===null)).toBe(true);
  expect(result.judgeEvent).toBeNull();
  expect(result.judgeEvidenceInvalid).toBe(true);
});
it('still fails closed on malformed basic roster rows even when judge evidence is invalid',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(wrap({...base,judgeEvent:{},users:[{...mockUser(1),payrollStatus:'INVALID'}]})));
  await expect(adminApi.users(token)).rejects.toMatchObject({status:0});
});

it('maps only the known ALL preview batch limit to selection guidance, preserving other HTTP failures',async()=>{
  const fetchMock=vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({success:false,data:null,error:{code:'ADMIN_BATCH_LIMIT',message:'ignored'}}),{status:409}))
    .mockResolvedValueOnce(new Response('gateway conflict',{status:409}));
  vi.stubGlobal('fetch',fetchMock);
  await expect(adminApi.preview(token,{scope:'ALL',userIds:[]})).rejects.toMatchObject({
    status:409,code:'ADMIN_BATCH_LIMIT',message:'전체 승인 대상이 100명을 초과했어요. 100명 이하씩 선택해 월급을 지급해 주세요.'});
  await expect(adminApi.preview(token,{scope:'ALL',userIds:[]})).rejects.toMatchObject({status:409,code:undefined});
});

it('accepts 100 selected payroll candidates and results with a larger signed ticket',async()=>{
  const candidates=Array.from({length:100},(_,i)=>({...ready,userId:'user_'+(i+1)}));
  const ticket='A'.repeat(36000);
  const previewValue={...candidate,candidates,eligibleCount:100,ticket};
  const payments=candidates.map(c=>({userId:c.userId,state:'PAID',reason:null,amountKrw:3200000,
    salaryId:'synthetic',creditedAt:'2026-12-09T07:01:00+09:00',notificationStatus:'PENDING'}));
  const fetchMock=vi.fn().mockResolvedValueOnce(wrap(previewValue)).mockResolvedValueOnce(wrap({operationId,demoDate:previewValue.demoDate,results:payments}));
  vi.stubGlobal('fetch',fetchMock);
  const p=await adminApi.preview(token,{scope:'SELECTED',userIds:candidates.map(c=>c.userId)});
  expect(p.eligibleCount).toBe(100);
  expect((await adminApi.confirm(token,p)).results).toHaveLength(100);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ticket});
});

it('rejects 101 ALL preview candidates and leaves reset selection ceiling unchanged',async()=>{
  const candidates=Array.from({length:101},(_,i)=>({...ready,userId:'user_'+(i+1)}));
  const fetchMock=vi.fn().mockResolvedValueOnce(wrap({...candidate,candidates,eligibleCount:101}));
  vi.stubGlobal('fetch',fetchMock);
  await expect(adminApi.preview(token,{scope:'ALL',userIds:[]})).rejects.toMatchObject({status:0});
  await expect(adminApi.resetPreview(token,{scope:'SELECTED',userIds:candidates.slice(0,51).map(c=>c.userId)})).rejects.toMatchObject({status:400});
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
