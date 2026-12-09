import { assertRealApiAllowed } from '../app/serviceMode';
import { adminApi, AdminApiError } from './admin';

export type AdminStreamEvent='ready'|'invalidate'|'keepalive';
const MAX_FRAME=1024;
const invalid=()=>new Error('관리자 변경 신호 형식 오류');

/** 고정된 신호만 허용. 사용자 값이나 임의 이벤트를 목록/지급 상태로 사용하지 않는다. */
export class AdminEventParser {
  private rest='';
  private event:AdminStreamEvent|null=null;
  private data:string|null=null;
  private frameSize=0;
  private ready=false;

  push(chunk:string):AdminStreamEvent[]{
    this.rest+=chunk;
    const events:AdminStreamEvent[]=[];
    let newline:number;
    while((newline=this.rest.indexOf('\n'))>=0){
      let line=this.rest.slice(0,newline);
      this.rest=this.rest.slice(newline+1);
      if(line.endsWith('\r'))line=line.slice(0,-1);
      this.frameSize+=line.length+1;
      if(this.frameSize>MAX_FRAME)throw invalid();
      if(line===''){
        if(this.event===null&&this.data===null){this.frameSize=0;continue;}
        if(this.event===null||this.data===null)throw invalid();
        let value:unknown;
        try{value=JSON.parse(this.data);}catch{throw invalid();}
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1
          ||!('v' in value)||value.v!==1)throw invalid();
        if(!this.ready&&this.event!=='ready'||this.ready&&this.event==='ready')throw invalid();
        this.ready=true;events.push(this.event);
        this.event=null;this.data=null;this.frameSize=0;
        continue;
      }
      const colon=line.indexOf(':');
      if(colon<0)throw invalid();
      const key=line.slice(0,colon);
      const value=line.slice(colon+1).replace(/^ /,'');
      if(key==='event'&&this.event===null&&(value==='ready'||value==='invalidate'||value==='keepalive'))this.event=value;
      else if(key==='data'&&this.data===null)this.data=value;
      else throw invalid();
    }
    if(this.rest.length+this.frameSize>MAX_FRAME)throw invalid();
    return events;
  }
  finish(){
    if(this.rest||this.event!==null||this.data!==null)throw invalid();
  }
}

export type StreamEnd='retry'|'unsupported'|'capacity';

/** 기존 admin 인증 경계에서 GET만 전송. EventSource 대신 명시 헤더를 지원하는 fetch. */
export async function streamAdminEvents(token:string,signal:AbortSignal,onEvent:(event:AdminStreamEvent)=>void):Promise<StreamEnd>{
  assertRealApiAllowed();
  if(window.location.protocol!=='https:'||window.top!==window.self||!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new AdminApiError(403);
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  const abortReader=()=>{if(reader)void reader.cancel().catch(()=>undefined);};
  let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  let watchdog:number|undefined;
  const arm=(ms:number)=>{
    window.clearTimeout(watchdog);watchdog=window.setTimeout(cancel,ms);
  };
  signal.addEventListener('abort',cancel,{once:true});
  controller.signal.addEventListener('abort',abortReader,{once:true});
  if(signal.aborted)cancel();
  arm(20000);
  try{
    const response=await fetch(new URL('/api/v1/internal/admin/events',window.location.origin),{
      method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:controller.signal,headers:{Accept:'text/event-stream',Authorization:'Bearer '+token,'X-Payday-Admin':'1'},
    });
    if(response.status===404||response.status===405||response.status===403){
      // 구버전의 denyAll(403)과 실제 인증 실패를 구분. stream 권한을 우회하지 않고
      // 기존 /session까지 정상일 때만 기존 GET polling을 허용한다.
      if(response.body)await response.body.cancel().catch(()=>undefined);
      const current=await adminApi.session(token,controller.signal);
      if(current.expiresAtEpochSeconds<=Date.now()/1000)throw new AdminApiError(503);
      return 'unsupported';
    }
    if(response.status===409||response.status===429){
      const failure:unknown=await response.json().catch(()=>null);
      const code=failure&&typeof failure==='object'&&'success' in failure&&failure.success===false
        &&'error' in failure&&failure.error&&typeof failure.error==='object'&&'code' in failure.error
        ?failure.error.code:null;
      if(response.status===409&&code==='ADMIN_SSE_UNAVAILABLE')return 'retry';
      // 슬롯 부족만 읽기 예산 초과와 분리한다. 일반/Gateway/미확인 429는 기존 정지 유지.
      if(response.status===429&&code==='ADMIN_SSE_STREAM_LIMIT')return 'capacity';
      throw new AdminApiError(response.status);
    }
    if(!response.ok){
      if(response.body)void response.body.cancel().catch(()=>undefined);
      if([401,403,429,503].includes(response.status))throw new AdminApiError(response.status);
      return 'retry';
    }
    if(!/^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('Content-Type')??'')||!response.body)throw invalid();
    reader=response.body.getReader();
    if(controller.signal.aborted){await reader.cancel();return 'retry';}
    const parser=new AdminEventParser();
    const decoder=new TextDecoder('utf-8',{fatal:true});
    for(;;){
      const {done,value}=await reader.read();
      if(controller.signal.aborted)return 'retry';
      if(done){
        for(const event of parser.push(decoder.decode()))onEvent(event);
        parser.finish();return 'retry';
      }
      // 정상 서버는 1KiB 미만 frame만 사용한다. 과도한 단일 chunk도 복구 대상으로 처리.
      if(value.byteLength>65536)throw invalid();
      for(const event of parser.push(decoder.decode(value,{stream:true}))){
        arm(25000);onEvent(event);
      }
    }
  }finally{
    window.clearTimeout(watchdog);
    signal.removeEventListener('abort',cancel);
    controller.abort();
    if(reader){await reader.cancel().catch(()=>undefined);reader.releaseLock();}
  }
}
