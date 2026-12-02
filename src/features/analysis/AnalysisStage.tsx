import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';

export interface AnalysisQuestion { title: string; scenario: string; choices: readonly [string,string] }
export function AnalysisStage({question,onReady}:{question?: AnalysisQuestion;onReady:(answer:number|null)=>void}){
  const [phase,setPhase]=useState<'loading'|'question'|'preparing'>('loading');
  const [answer,setAnswer]=useState<number|null>(null);
  useEffect(()=>{
    if(phase==='question')return;
    const timer=window.setTimeout(()=>{
      if(phase==='loading' && question)setPhase('question');
      else if(phase==='loading')setPhase('preparing');
      else onReady(answer);
    },1100);
    return ()=>window.clearTimeout(timer);
  },[phase,question,answer,onReady]);
  return <section className="payday-with-action" aria-live="polite">
    <small>이번 월급 분석</small><h1>{phase==='preparing'?'세 친구가 배분안을 준비해요':'이번 달 돈의 흐름을 살펴봐요'}</h1>
    <div className="card"><p>{phase==='preparing'?'푸딩 · 위비 · 두지':'생활비 · 납부 일정 · 저축과 투자'}</p><progress aria-label="분석 진행 중"/></div>
    {phase==='question' && question && <QuestionSheet question={question} onChoose={i=>{setAnswer(i);setPhase('preparing');}}/>}
  </section>
}
import { useRef } from 'react';
function QuestionSheet({question,onChoose}:{question:AnalysisQuestion;onChoose:(i:number)=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return ()=>dialog?.close();},[]);
  return <dialog ref={ref} aria-labelledby="analysis-question-title" onCancel={e=>e.preventDefault()} style={{position:'fixed',inset:'auto 0 0',margin:'0 auto',width:'min(100%,430px)',maxWidth:'100%',padding:'24px var(--gutter) max(24px,env(safe-area-inset-bottom))',border:0,borderRadius:'24px 24px 0 0',color:'var(--c-text)'}}>
    <small>두지의 질문</small><h2 id="analysis-question-title">{question.title}</h2><p>{question.scenario}</p>
    {question.choices.map((label,i)=><Button key={label} variant="secondary" onClick={()=>onChoose(i)}>{label}</Button>)}
  </dialog>;
}
