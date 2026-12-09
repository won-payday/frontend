// @vitest-environment-options {"url":"https://admin.example.invalid/admin"}
import { afterEach, expect, it, vi } from 'vitest';
import { adminApi, AdminApiError } from './admin';
import { AdminEventParser, streamAdminEvents } from './adminRealtime';

const token='A'.repeat(43);
const frame=(event:string)=>'event:'+event+'\ndata:{"v":1}\n\n';
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});

it('parses split LF/CRLF frames and only fixed versioned signal names',()=>{
  const parser=new AdminEventParser();
  expect(parser.push('event:ready\r')).toEqual([]);
  expect(parser.push('\ndata: {"v":1}\r\n\r')).toEqual([]);
  expect(parser.push('\n'+frame('invalidate')+'event:keep')).toEqual(['ready','invalidate']);
  expect(parser.push('alive\ndata:{"v":1}\n\n')).toEqual(['keepalive']);
  expect(()=>parser.finish()).not.toThrow();
});
it('rejects missing ready, duplicate ready, extra data fields, oversize and partial EOF',()=>{
  expect(()=>new AdminEventParser().push(frame('invalidate'))).toThrow();
  const parser=new AdminEventParser();
  parser.push(frame('ready'));
  expect(()=>parser.push(frame('ready'))).toThrow();
  for(const text of ['event:ready\ndata:{"v":1,"userId":"synthetic"}\n\n',
    'event:other\ndata:{"v":1}\n\n','x'.repeat(1025),'event:ready\ndata:not-json\n\n'])
    expect(()=>new AdminEventParser().push(text)).toThrow();
  const partial=new AdminEventParser();partial.push('event:ready\n');
  expect(()=>partial.finish()).toThrow();
});
it('uses a single same-origin credential-free-cookie GET and returns retry on normal stream end',async()=>{
  const encoder=new TextEncoder();
  const response=new Response(new ReadableStream<Uint8Array>({start(controller){
    controller.enqueue(encoder.encode('event:rea'));
    controller.enqueue(encoder.encode('dy\ndata:{"v":1}\n\n'+frame('invalidate')));
    controller.close();
  }}),{headers:{'Content-Type':'text/event-stream; charset=utf-8'}});
  const fetchMock=vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch',fetchMock);
  const seen=vi.fn();
  await expect(streamAdminEvents(token,new AbortController().signal,seen)).resolves.toBe('retry');
  expect(seen.mock.calls).toEqual([['ready'],['invalidate']]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url,options]=fetchMock.mock.calls[0];
  expect(String(url)).toBe('https://admin.example.invalid/api/v1/internal/admin/events');
  expect(options).toMatchObject({method:'GET',credentials:'omit',cache:'no-store',redirect:'error',
    headers:{Accept:'text/event-stream',Authorization:'Bearer '+token,'X-Payday-Admin':'1'}});
});
it('uses existing session confirmation for unsupported old servers but preserves auth and rate errors',async()=>{
  const fetchMock=vi.fn()
    .mockResolvedValueOnce(new Response(null,{status:403}))
    .mockResolvedValueOnce(new Response(null,{status:404}))
    .mockResolvedValueOnce(new Response(null,{status:429}))
    .mockResolvedValueOnce(new Response(null,{status:503}));
  vi.stubGlobal('fetch',fetchMock);
  const session=vi.spyOn(adminApi,'session').mockResolvedValueOnce({authenticated:true,expiresAtEpochSeconds:Math.floor(Date.now()/1000)+60})
    .mockRejectedValueOnce(new AdminApiError(401));
  const signal=new AbortController().signal;
  await expect(streamAdminEvents(token,signal,vi.fn())).resolves.toBe('unsupported');
  await expect(streamAdminEvents(token,signal,vi.fn())).rejects.toMatchObject({status:401});
  await expect(streamAdminEvents(token,signal,vi.fn())).rejects.toMatchObject({status:429});
  await expect(streamAdminEvents(token,signal,vi.fn())).rejects.toMatchObject({status:503});
  expect(session).toHaveBeenCalledTimes(2);
});
it('recognizes only the dedicated listener-unavailable 409 as fallback and refuses invalid content type',async()=>{
  const fetchMock=vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({success:false,error:{code:'ADMIN_SSE_UNAVAILABLE'}}),{status:409}))
    .mockResolvedValueOnce(new Response(null,{status:409}))
    .mockResolvedValueOnce(new Response('not a stream',{headers:{'Content-Type':'application/json'}}));
  vi.stubGlobal('fetch',fetchMock);
  const signal=new AbortController().signal;
  await expect(streamAdminEvents(token,signal,vi.fn())).resolves.toBe('retry');
  await expect(streamAdminEvents(token,signal,vi.fn())).rejects.toMatchObject({status:409});
  await expect(streamAdminEvents(token,signal,vi.fn())).rejects.toThrow();
});
it('recovers only the explicit SSE capacity 429; common or unknown 429 still stops',async()=>{
  const failure=(code:string)=>new Response(JSON.stringify({success:false,error:{code}}),{status:429});
  const fetchMock=vi.fn().mockResolvedValueOnce(failure('ADMIN_SSE_STREAM_LIMIT'))
    .mockResolvedValueOnce(failure('ADMIN_RATE_LIMIT')).mockResolvedValueOnce(failure('OTHER'))
    .mockResolvedValueOnce(new Response('gateway limited',{status:429}))
    .mockResolvedValueOnce(new Response(JSON.stringify({success:true,error:{code:'ADMIN_SSE_STREAM_LIMIT'}}),{status:429}));
  vi.stubGlobal('fetch',fetchMock);
  const signal=new AbortController().signal;
  await expect(streamAdminEvents(token,signal,vi.fn())).resolves.toBe('capacity');
  for(let i=0;i<4;i++)await expect(streamAdminEvents(token,signal,vi.fn())).rejects.toMatchObject({status:429});
});
it('cancels an open reader on logout or the initial ready watchdog',async()=>{
  vi.useFakeTimers();
  const cancelled=vi.fn();
  const fetchMock=vi.fn().mockImplementation(()=>Promise.resolve(new Response(
    new ReadableStream<Uint8Array>({cancel:cancelled}),{headers:{'Content-Type':'text/event-stream'}})));
  vi.stubGlobal('fetch',fetchMock);
  const first=new AbortController();
  const a=streamAdminEvents(token,first.signal,vi.fn());
  await vi.advanceTimersByTimeAsync(1);first.abort();
  await expect(a).resolves.toBe('retry');
  const b=streamAdminEvents(token,new AbortController().signal,vi.fn());
  await vi.advanceTimersByTimeAsync(20001);
  await expect(b).resolves.toBe('retry');
  expect(cancelled).toHaveBeenCalledTimes(2);
});
