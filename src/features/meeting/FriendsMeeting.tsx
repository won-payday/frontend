import { PaydayActions } from '../../components/layout/PaydayActions';
import {
  type ReactNode,
  useLayoutEffect,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  Pause,
  Play,
  SkipForward,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { formatWon } from '../../utils/format';
import { mockResponse } from '../allocation/mockResponse';
import './meeting.css';

export interface Presentation {
  role: 'pudding' | 'wibee' | 'dooji';
  name: string;
  image: string;
  title: string;
  highlight: string;
  ending: string;
  rows: { label: string; amount: number; share: string; color: string }[];
  advantage: string;
  drawback: string;
  opening: string;
  opinions: Record<string, { challenge: string; reply: string }>;
}
function emphasis(text: string) {
  return text
    .split(
      /(\d[\d,]*원|비상금|정기이체|약정 상환|추가 상환|투자계좌|자동납입)/g,
    )
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}
function Speech({
  text,
  count,
  reserve = false,
}: {
  text: string;
  count: number;
  reserve?: boolean;
}) {
  return (
    <span aria-label={text}>
      <span aria-hidden="true">
        {emphasis(text.slice(0, count))}
        {reserve && (
          <i className="speech-rest">{emphasis(text.slice(count))}</i>
        )}
      </span>
    </span>
  );
}

function SpeechHeight({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const inner = content.current!;
    const outer = inner.parentElement!;
    const measure = () => {
      outer.style.height = inner.getBoundingClientRect().height + 'px';
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="speech-height">
      <div ref={content}>{children}</div>
    </div>
  );
}

function WaitingDots({ label }: { label: string }) {
  return (
    <span className="meeting-wait" role="status" aria-label={label}>
      <i />
      <i />
      <i />
    </span>
  );
}
function Conversation({
  candidate,
  critic,
  firstPeer,
  heard,
  openingCount,
  onHeard,
}: {
  candidate: Presentation;
  critic?: Presentation;
  firstPeer: boolean;
  heard: boolean;
  openingCount: number;
  onHeard: (key: string) => void;
}) {
  const fixture = critic && candidate.opinions[critic.role];
  const key = candidate.role + (critic?.role ?? '');
  const [pair, setPair] = useState(heard ? fixture : undefined);
  const [count, setCount] = useState(0);
  const immediate =
    heard || matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (!fixture || heard) return;
    const controller = new AbortController();
    mockResponse(fixture, 500, controller.signal).then(setPair, () => {});
    return () => controller.abort();
  }, [fixture, heard]);
  const [replyText, setReplyText] = useState(
    heard ? fixture?.reply : undefined,
  );
  const challengeLength = pair?.challenge.length ?? 0;
  const reply = !!pair && (immediate || count >= challengeLength);
  useEffect(() => {
    if (!pair || !reply || heard) return;
    const controller = new AbortController();
    mockResponse(pair.reply, 450, controller.signal).then(
      setReplyText,
      () => {},
    );
    return () => controller.abort();
  }, [pair, reply, heard]);
  useEffect(() => {
    if (!pair) return;
    const start = replyText ? challengeLength : 0;
    const end = start + (replyText?.length ?? challengeLength);
    if (immediate) {
      if (replyText) onHeard(key);
      return;
    }
    const began = performance.now();
    const timer = setInterval(() => {
      const n = Math.min(
        end,
        start + Math.floor((performance.now() - began) / 42),
      );
      setCount(n);
      if (n === end) {
        clearInterval(timer);
        if (replyText) onHeard(key);
      }
    }, 42);
    return () => clearInterval(timer);
  }, [pair, replyText, challengeLength, immediate, onHeard, key]);
  return (
    <>
      <div className="friend-speaker">
        <img src={candidate.image} alt={candidate.name} />
        <div className="friend-bubble">
          <SpeechHeight>
            {reply && !replyText ? (
              <WaitingDots label="답변을 기다리는 중" />
            ) : reply && pair ? (
              <Speech
                text={pair.reply}
                count={immediate ? pair.reply.length : count - challengeLength}
              />
            ) : (
              <Speech text={candidate.opening} count={openingCount} reserve />
            )}
          </SpeechHeight>
        </div>
      </div>
      {critic && (
        <div
          className={'friend-opinion tone-' + critic.role}
          data-peer={firstPeer ? 'first' : 'last'}
          aria-label={critic.name + '의 의견'}
        >
          <SpeechHeight>
            {pair ? (
              <Speech
                text={pair.challenge}
                count={immediate ? challengeLength : count}
              />
            ) : (
              <WaitingDots label="의견을 기다리는 중" />
            )}
          </SpeechHeight>
        </div>
      )}
    </>
  );
}
const roles = { pudding: '안전', wibee: '효율', dooji: '성장' };
function MeetingRoom({
  plans,
  onStart,
}: {
  plans: Presentation[];
  onStart: () => void;
}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [ready, setReady] = useState(reduced);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), reduced ? 0 : 2700);
    return () => clearTimeout(timer);
  }, [reduced]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onStart, reduced ? 0 : 300);
    return () => clearTimeout(timer);
  }, [leaving, onStart, reduced]);
  return (
    <section
      className={
        'meeting-intro' + (ready ? ' ready' : '') + (leaving ? ' leaving' : '')
      }
    >
      <h1>
        이번 월급을
        <br />세 친구가 의논해요
      </h1>
      <div
        className="meeting-scene"
        aria-label="두지, 위비, 푸딩이 회의 테이블에 모였어요"
      >
        <div className="meeting-table" aria-hidden="true">
          <span className="meeting-tabletop" />
          {plans.map((p) => (
            <img
              key={p.role}
              className={'meeting-paper paper-' + p.role}
              src={'/payday/' + p.role + '-prop.svg'}
              alt=""
            />
          ))}
        </div>
        {[...plans].reverse().map((p) => (
          <div key={p.role} className={'meeting-seat tone-' + p.role}>
            <div className="meeting-body">
              <img src={p.image} alt="" />
              <img
                className="carried-prop"
                src={'/payday/' + p.role + '-prop.svg'}
                alt=""
              />
            </div>
            <span>
              <b>{p.name}</b> {roles[p.role]}
            </span>
          </div>
        ))}
      </div>
      <small>세 친구가 모두 모였어요!</small>
      <strong>
        지금부터 세 친구의
        <br />
        이야기를 들어볼게요!
      </strong>
      <Button disabled={!ready || leaving} onClick={() => setLeaving(true)}>
        회의 시작하기 <ArrowRight size={17} />
      </Button>
    </section>
  );
}
export function FriendsMeeting({
  plans,
  onSelect,
  review = false,
  excluded,
}: {
  plans: Presentation[];
  review?: boolean;
  excluded?: number;
  onSelect: (index: number) => void;
}) {
  const [started, setStarted] = useState(review);
  const [index, setIndex] = useState(0),
    [finished, setFinished] = useState(review),
    [paused, setPaused] = useState(false);
  const [critic, setCritic] = useState<Presentation>(),
    [seen, setSeen] = useState<string[]>([]),
    [replay, setReplay] = useState(false);
  const picker = useRef<HTMLDialogElement>(null),
    touch = useRef<{ x: number; y: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const duration = Math.min(
    13000,
    Math.max(8000, 7000 + (plans[index]?.opening.length ?? 0) * 40),
  );
  useEffect(() => {
    if (!started || finished || paused) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(),
        delta = Math.min(100, now - last);
      last = now;
      if (!document.hidden) setElapsed((value) => value + delta);
    }, 38);
    return () => clearInterval(timer);
  }, [started, finished, paused]);
  useEffect(() => {
    if (finished || elapsed < duration) return;
    const timer = setTimeout(() => {
      if (index === plans.length - 1) setFinished(true);
      else {
        setElapsed(0);
        setIndex(index + 1);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [elapsed, duration, index, plans.length, finished]);
  const onHeard = useCallback((key: string) => {
    setSeen((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }, []);
  if (!plans.length) return <p>아직 준비된 배분안이 없어요.</p>;
  if (!started)
    return <MeetingRoom plans={plans} onStart={() => setStarted(true)} />;
  const p = plans[index],
    others = plans.filter((v) => v !== p);
  function move(to: number) {
    if (finished) {
      setIndex(Math.max(0, Math.min(plans.length - 1, to)));
      setCritic(undefined);
    }
  }
  function opinion(other: Presentation) {
    const key = p.role + other.role;
    setReplay(seen.includes(key));
    if (critic?.role === other.role) {
      setCritic(undefined);
      return;
    }
    setCritic(other);
  }
  return (
    <section
      className={'friends payday-with-action tone-' + p.role}
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as Element).closest('button,dialog'))
          touch.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerCancel={() => {
        touch.current = null;
      }}
      onPointerUp={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.clientX - start.x;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - start.y))
          move(index + (dx < 0 ? 1 : -1));
      }}
      onKeyDown={(e) => {
        if (picker.current?.open || !finished) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          move(index + (e.key === 'ArrowRight' ? 1 : -1));
        }
      }}
    >
      <div className="friend-progress">
        {plans.map((v, i) => (
          <i
            key={v.role}
            className={
              'tone-' +
              v.role +
              ' ' +
              (finished
                ? ''
                : i < index
                  ? 'filled'
                  : i === index
                    ? 'playing'
                    : '')
            }
            style={
              i === index && !finished
                ? {
                    backgroundSize:
                      Math.min(100, (100 * elapsed) / duration) + '% 100%',
                  }
                : undefined
            }
          />
        ))}
      </div>
      <div className="friend-tools">
        <span style={{ visibility: finished ? 'visible' : 'hidden' }}>
          세 친구의 발표가 끝났어요. 의견을 비교해 보세요.
        </span>
        <div style={{ visibility: finished ? 'hidden' : 'visible' }}>
          <button onClick={() => setPaused(!paused)}>
            {paused ? (
              <Play aria-hidden size={13} />
            ) : (
              <Pause aria-hidden size={13} />
            )}{' '}
            {paused ? '이어서 보기' : '일시정지'}
          </button>
          <button
            onClick={() => {
              setPaused(false);
              setFinished(true);
            }}
          >
            <SkipForward aria-hidden size={14} /> 발표 건너뛰기
          </button>
        </div>
      </div>
      <div className="friend-stage">
        <div className="friend-center" key={p.role}>
          <h1>
            {p.title} <em>{p.highlight}</em> {p.ending}
          </h1>
          <div className="friend-card">
            <div className="friend-bar">
              {p.rows.map((r) => (
                <i
                  key={r.label}
                  style={{ width: r.share, background: r.color }}
                />
              ))}
            </div>
            {p.rows.map((r) => (
              <div key={r.label} className="friend-row">
                <i style={{ background: r.color }} />
                <span>{r.label}</span>
                <small>{r.share}</small>
                <b>{formatWon(r.amount)}</b>
              </div>
            ))}
            <hr />
            <div className="friend-trade gain">
              <b>좋은 점</b> {p.advantage}
            </div>
            <div className="friend-trade cost">
              <b>감수할 점</b> {p.drawback}
            </div>
          </div>
          <Conversation
            key={p.role + (critic?.role ?? '')}
            candidate={p}
            critic={critic}
            firstPeer={critic === others[0]}
            heard={replay}
            openingCount={
              finished || matchMedia('(prefers-reduced-motion: reduce)').matches
                ? p.opening.length
                : Math.floor(elapsed / 38)
            }
            onHeard={onHeard}
          />

          {!critic && (
            <small
              className="friend-hint"
              style={{ visibility: finished ? 'visible' : 'hidden' }}
            >
              {others.map((v) => v.name).join('랑 ')}가 할 말이 있어요!
            </small>
          )}
          <div className="friend-peers">
            {others.map((o) => (
              <button
                className={'tone-' + o.role}
                disabled={!finished}
                aria-pressed={critic?.role === o.role}
                key={o.role}
                onClick={() => opinion(o)}
              >
                <span className="peer-face">
                  <img src={o.image} alt="" />
                  {finished && !seen.includes(p.role + o.role) && <i />}
                </span>
                {o.name}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="friend-nav">
        <button
          disabled={!finished || index === 0}
          aria-label="이전 배분안"
          onClick={() => move(index - 1)}
        >
          <ChevronLeft size={19} />
        </button>
        {plans.map((v, i) => (
          <button
            key={v.role}
            className="friend-dot"
            aria-label={v.name + '의 배분안'}
            aria-current={i === index ? 'step' : undefined}
            disabled={!finished}
            onClick={() => move(i)}
          >
            <i className={i === index ? 'filled' : ''} />
          </button>
        ))}
        <button
          disabled={!finished || index === plans.length - 1}
          aria-label="다음 배분안"
          onClick={() => move(index + 1)}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <PaydayActions>
        <Button
          disabled={!finished}
          onClick={() => picker.current?.showModal()}
        >
          배분안 선택하기
        </Button>
      </PaydayActions>
      <dialog ref={picker} className="friend-picker" aria-label="배분안 선택">
        <h2>분배안 선택하기</h2>
        {[1, 0, 2].map((i) => {
          const v = plans[i];
          return (
            i !== excluded && (
              <button
                className={'choice tone-' + v.role}
                key={v.role}
                onClick={() => {
                  picker.current?.close();
                  onSelect(i);
                }}
              >
                <img src={v.image} alt="" />
                <b>{v.name}</b>
                <small>{roles[v.role]}</small>
                <ChevronRight className="choice-chevron" size={18} aria-hidden="true" />
              </button>
            )
          );
        })}
        <button onClick={() => picker.current?.close()}>닫기</button>
      </dialog>
    </section>
  );
}
