import { useEffect, useState, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { usePaydayLabel } from '../../components/layout/usePaydayLabel';
import type { Presentation } from '../meeting/FriendsMeeting';
import { mockResponse } from '../allocation/mockResponse';
import './analysis.css';
const steps = [
  '최근 소비 패턴을 살펴보고 있어요',
  '이번 달 정기지출을 확인하고 있어요',
  '대출 상환 일정을 확인하고 있어요',
  '저축과 투자 현황을 살펴보고 있어요',
  '세 친구의 회의를 준비하고 있어요',
];
const friends = [
  ['pudding', '푸딩', '안전'],
  ['wibee', '위비', '효율'],
  ['dooji', '두지', '성장'],
];

export interface AnalysisQuestion {
  title: string;
  scenario: string;
  choices: readonly [string, string];
}
export function AnalysisStage({
  loadObjectiveQuestion,
  loadQuestion,
  loadPlans,
  onReady,
}: {
  loadObjectiveQuestion: (
    signal: AbortSignal,
  ) => Promise<AnalysisQuestion | undefined>;
  loadQuestion: (
    signal: AbortSignal,
    objectiveAnswer: number | null,
  ) => Promise<AnalysisQuestion | undefined>;
  loadPlans: (
    answer: number | null,
    signal: AbortSignal,
  ) => Promise<Presentation[]>;
  onReady: (answer: number | null, plans: Presentation[]) => void;
}) {
  const [phase, setPhase] = useState<
    'loading' | 'objective' | 'asking' | 'question' | 'preparing'
  >('loading');
  const [question, setQuestion] = useState<AnalysisQuestion>();
  const [objectiveAnswer, setObjectiveAnswer] = useState<number | null>(null);
  const [answer, setAnswer] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const showingQuestion = phase === 'question' || phase === 'objective';
  const objective = phase === 'loading' || phase === 'objective';
  usePaydayLabel(objective ? '이번 월급 분석' : '세 친구의 분석');
  useEffect(() => {
    if (phase === 'question' || phase === 'objective') return;
    const controller = new AbortController(),
      signal = controller.signal;
    const progress =
      phase === 'loading'
        ? setInterval(
            () => setStep((n) => Math.min(n + 1, steps.length - 1)),
            1600,
          )
        : undefined;
    async function run() {
      if (phase === 'loading') {
        const [result] = await Promise.all([
          loadObjectiveQuestion(signal),
          mockResponse(null, steps.length * 1600, signal),
        ]);
        if (signal.aborted) return;
        setQuestion(result);
        setPhase(result ? 'objective' : 'asking');
      } else if (phase === 'asking') {
        const result = await loadQuestion(signal, objectiveAnswer);
        if (!signal.aborted) {
          setQuestion(result);
          setPhase(result ? 'question' : 'preparing');
        }
      } else {
        const plans = await loadPlans(answer, signal);
        if (!signal.aborted) onReady(answer, plans);
      }
    }
    void run().catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      clearInterval(progress);
    };
  }, [
    phase,
    answer,
    objectiveAnswer,
    loadObjectiveQuestion,
    loadPlans,
    loadQuestion,
    onReady,
    attempt,
  ]);
  if (failed)
    return (
      <section role="alert">
        응답을 받지 못했어요.{' '}
        <button
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          다시 시도하기
        </button>
      </section>
    );
  return (
    <section
      key={objective ? 'objective-analysis' : 'friends-analysis'}
      className={
        'analysis-stage-view' + (showingQuestion ? ' has-question' : '')
      }
    >
      {objective ? (
        <img
          className="analysis-art"
          src="/payday/wibee-saving.png"
          alt="돼지저금통을 든 위비"
        />
      ) : (
        <div className="analysis-friends">
          {friends.map(([key, name, role]) => (
            <span key={key} className={'tone-' + key}>
              <img src={'/payday/' + key + '.svg'} alt="" />
              <b>{name}</b>
              <small>{role}</small>
            </span>
          ))}
        </div>
      )}
      <h1>
        {objective
          ? '내 금융정보를 살펴보고 있어요'
          : '세 친구가 각자의 의견을 정리하고 있어요'}
      </h1>
      <p key={(objective ? 'objective' : 'friends') + step} role="status">
        {objective
          ? steps[step]
          : '같은 금융정보를 서로 다른 관점에서 살펴봐요.'}
      </p>
      <div
        className={objective ? 'analysis-dots' : 'analysis-dots wave-dots'}
        aria-hidden="true"
      >
        {(objective ? steps : friends).map((_, i) => (
          <i key={i} className={i === step || !objective ? 'current' : ''} />
        ))}
      </div>
      {showingQuestion && question && (
        <QuestionSheet
          question={question}
          objective={objective}
          onChoose={(i) => {
            if (objective) {
              setObjectiveAnswer(i);
              setPhase('asking');
              return;
            }
            setAnswer(i);
            setPhase('preparing');
          }}
        />
      )}
    </section>
  );
}

function QuestionSheet({
  objective,
  question,
  onChoose,
}: {
  objective: boolean;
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
      className="analysis-question tone-dooji"
    >
      {objective ? (
        <b>금융정보 확인</b>
      ) : (
        <div className="question-author">
          <img src="/payday/dooji.svg" alt="" />
          <b>두지의 질문</b>
          <small>성장</small>
        </div>
      )}
      <h2 id="analysis-question-title">{question.title}</h2>
      <p>{question.scenario}</p>
      {question.choices.map((label, i) => (
        <button key={label} onClick={() => onChoose(i)}>
          {label}
          <ChevronRight size={16} />
        </button>
      ))}
    </dialog>
  );
}
