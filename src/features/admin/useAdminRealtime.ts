import { useEffect, useSyncExternalStore } from 'react';
import { AdminApiError } from '../../api/admin';
import { streamAdminEvents } from '../../api/adminRealtime';
import { rosterRefreshMs } from './adminUserView';

export type RealtimeMode='off'|'connecting'|'ready'|'fallback';
export type RefreshOutcome={kind:'busy'}|{kind:'stop'}|{kind:'success';minIntervalMs:number};
// 두 관리자가 같은 WAS에 있을 수 있으므로, 전체 순회 페이지 수에 비례한 최소 간격.
// 1.5초/페이지 후보: 두 관리자 최대 약 80 GET/min + 기존 120/min 한도에 여유.
export const realtimeRefreshFloorMs=(count:number)=>Math.max(1500,Math.ceil(count/50)*1500);
// SSE 빌드가 연결 장애로 복귀해도 두 관리자 기준 조회 예산 후보를 유지한다.
// OFF 빌드는 기존 polling 계약 그대로, 기본 5초 유지.
export const realtimePollingMs=(count:number,sseEnabled:boolean)=>Math.max(rosterRefreshMs(count),
  sseEnabled?realtimeRefreshFloorMs(count):0);
const subscribeVisibility=(notify:()=>void)=>{
  document.addEventListener('visibilitychange',notify);
  return ()=>document.removeEventListener('visibilitychange',notify);
};
const visible=()=>document.visibilityState!=='hidden';
const wait=(ms:number,signal:AbortSignal)=>new Promise<void>(resolve=>{
  const finish=()=>{window.clearTimeout(timer);signal.removeEventListener('abort',finish);resolve();};
  const timer=window.setTimeout(finish,ms);
  signal.addEventListener('abort',finish,{once:true});
  if(signal.aborted)finish();
});

type Options={
  enabled:boolean;active:boolean;token:string;expiresAt:number;
  refresh:()=>Promise<RefreshOutcome>;
  onMode:(mode:RealtimeMode)=>void;onStop:(error:AdminApiError)=>void;
};

/** Stream은 무데이터 invalidate만. 검산된 roster GET의 single-flight/trailing 갱신으로 수렴. */
export function useAdminRealtime({enabled,active,token,expiresAt,refresh,onMode,onStop}:Options){
  const isVisible=useSyncExternalStore(subscribeVisibility,visible,()=>true);
  useEffect(()=>{
    if(!enabled||!active||!isVisible){onMode('off');return;}
    const lifetime=new AbortController();
    const signal=lifetime.signal;
    let connection=0,attempt=0;
    let ready=false,dirty=false,inFlight=false;
    let nextAllowed=0;
    let flushTimer:number|undefined;
    const eligible=()=>!signal.aborted&&visible()&&Date.now()/1000<expiresAt;
    const clearFlush=()=>{window.clearTimeout(flushTimer);flushTimer=undefined;};
    const schedule=()=>{
      if(!eligible()||!ready||!dirty||inFlight||flushTimer!==undefined)return;
      flushTimer=window.setTimeout(()=>{flushTimer=undefined;void flush();},Math.max(250,nextAllowed-Date.now()));
    };
    async function flush(){
      if(!eligible()||!ready||!dirty||inFlight)return;
      const source=connection;
      dirty=false;inFlight=true;
      try{
        const result=await refresh();
        if(!eligible())return;
        if(result.kind==='busy'){dirty=ready;}
        else if(result.kind==='stop'){
          ready=false;lifetime.abort();onMode('off');
        }else{
          nextAllowed=Date.now()+result.minIntervalMs;
          if(ready&&source===connection)onMode('ready');
          else if(ready)dirty=true;
        }
      }catch{
        if(eligible()){ready=false;lifetime.abort();onStop(new AdminApiError(0));}
      }finally{inFlight=false;schedule();}
    }
    async function connect(){
      while(eligible()){
        connection++;
        const started=Date.now();
        ready=false;dirty=false;clearFlush();onMode('connecting');
        let unsupported=false,capacity=false;
        try{
          const ended=await streamAdminEvents(token,signal,event=>{
            if(!eligible())return;
            if(event==='ready'){ready=true;dirty=true;schedule();}
            else if(event==='invalidate'&&ready){dirty=true;schedule();}
          });
          unsupported=ended==='unsupported';
          capacity=ended==='capacity';
        }catch(error){
          if(!eligible())return;
          if(error instanceof AdminApiError){lifetime.abort();onStop(error);return;}
          // 네트워크/프레임/EOF는 read-only stream 장애이며 기존 GET으로 복구.
        }
        if(!eligible())return;
        ready=false;dirty=false;clearFlush();onMode('fallback');
        if(unsupported)return;
        if(Date.now()-started>=10000)attempt=0;
        // 이미 승인된 읽기 경계에서만 capacity fallback. 빠른 새로고침의 이전 슬롯
        // 반환을 기다리되, 공통 429는 위에서 중지한다. 지속 포화 시 15~30초 대기.
        const delay=(capacity?Math.min(30000,15000*2**Math.min(attempt++,1))
          :Math.min(15000,1000*2**Math.min(attempt++,4)))+Math.floor(Math.random()*250);
        await wait(delay,signal);
      }
    }
    void connect();
    return ()=>{lifetime.abort();clearFlush();};
  },[enabled,active,isVisible,token,expiresAt,refresh,onMode,onStop]);
}
