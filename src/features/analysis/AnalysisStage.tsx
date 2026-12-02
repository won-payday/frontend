import { useEffect, useState, useRef } from 'react';
import { Button } from '../../components/ui/Button';

export interface AnalysisQuestion {
  title: string;
  scenario: string;
  choices: readonly [string, string];
}
export function AnalysisStage({
  question,
  onReady,
}: {
  question?: AnalysisQuestion;
  onReady: (answer: number | null) => void;
}) {
  const [phase, setPhase] = useState<'loading' | 'question' | 'preparing'>(
    'loading',
  );
  const [answer, setAnswer] = useState<number | null>(null);
  useEffect(() => {
    if (phase === 'question') return;
    const timer = window.setTimeout(() => {
      if (phase === 'loading' && question) setPhase('question');
      else if (phase === 'loading') setPhase('preparing');
      else onReady(answer);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [phase, question, answer, onReady]);
  return (
    <section className="analysis-stage-view" aria-live="polite">
      {phase === 'preparing' ? (
        <div className="analysis-friends">
          {['pudding', 'wibee', 'dooji'].map((role, i) => (
            <span key={role}>
              <img src={'/payday/' + role + '.svg'} alt="" />
              <b>{['푸딩', '위비', '두지'][i]}</b>
            </span>
          ))}
        </div>
      ) : (
        <img
          className="analysis-art"
          src="/payday/wibee-saving.png"
          alt="돼지저금통을 든 위비"
        />
      )}
      <h1>
        {phase === 'preparing'
          ? '세 친구가 각자의 의견을 정리하고 있어요'
          : '내 금융정보를 살펴보고 있어요'}
      </h1>
      <p>
        {phase === 'preparing'
          ? '같은 금융정보를 서로 다른 관점에서 살펴봐요.'
          : '이번 달 생활비와 납부 일정을 확인하고 있어요'}
      </p>
      <progress aria-label="분석 진행 중" />
      {phase === 'question' && question && (
        <QuestionSheet
          question={question}
          onChoose={(i) => {
            setAnswer(i);
            setPhase('preparing');
          }}
        />
      )}
    </section>
  );
}

function QuestionSheet({
  question,
  onChoose,
}: {
  question: AnalysisQuestion;
  onChoose: (i: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="analysis-question-title"
      onCancel={(e) => e.preventDefault()}
      style={{
        position: 'fixed',
        inset: 'auto 0 0',
        margin: '0 auto',
        width: 'min(100%,430px)',
        maxWidth: '100%',
        padding: '24px var(--gutter) max(24px,env(safe-area-inset-bottom))',
        border: 0,
        borderRadius: '24px 24px 0 0',
        color: 'var(--c-text)',
      }}
    >
      <small>두지의 질문</small>
      <h2 id="analysis-question-title">{question.title}</h2>
      <p>{question.scenario}</p>
      {question.choices.map((label, i) => (
        <Button key={label} variant="secondary" onClick={() => onChoose(i)}>
          {label}
        </Button>
      ))}
    </dialog>
  );
}
