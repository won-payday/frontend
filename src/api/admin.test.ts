// @vitest-environment-options {"url":"https://admin.example.invalid/admin"}
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminApi, AdminApiError } from './admin';

const token='A'.repeat(43);
const base={registeredUsers:12,onlineUsers:null,presenceEnabled:false,observedAt:'2026-12-09T07:00:00+09:00',nextCursor:null,users:[]};
const operationId='d2719b49-68f0-4b2b-bdd2-283046283b7c';
const ready={userId:'user_1',role:'STUDENT',persona:'P01',status:'READY',reason:null,amountKrw:3200000};
const candidate={operationId,demoDate:'2026-12-09',expiresAtEpochSeconds:Math.floor(Date.now()/1000)+120,candidates:[ready],eligibleCount:1,ticket:'synthetic-test-ticket'};
const wrap=(data:unknown)=>new Response(JSON.stringify({success:true,data,error:null}),{status:200});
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
