import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { formatWon } from '../../utils/format';
import './meeting.css';

export interface Presentation {
  role: 'pudding' | 'wibee' | 'dooji';
  name: string;
  image: string;
  title: string;
  highlight: string;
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
function useTyping(text: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!text || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(
      () => setCount((prev) => Math.min(text.length, prev + 2)),
      26,
    );
    const stop = setTimeout(
      () => clearInterval(timer),
      Math.ceil(text.length / 2) * 26 + 30,
    );
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [text]);
  return matchMedia('(prefers-reduced-motion: reduce)').matches
    ? text
    : text.slice(0, count);
}
function Conversation({
  candidate,
  critic,
  heard,
}: {
  candidate: Presentation;
  critic?: Presentation;
  heard: boolean;
}) {
  const pair = critic ? candidate.opinions[critic.role] : undefined;
  const typed = useTyping(heard ? '' : (pair?.challenge ?? ''));
  const challenge = heard ? pair?.challenge : typed;
  const ready = !!pair && challenge === pair.challenge;
  return (
    <>
      <div className="friend-speaker">
        <img src={candidate.image} alt={candidate.name} />
        <div className="friend-bubble">
          {ready ? (
            <Reply text={pair.reply} heard={heard} />
          ) : (
            emphasis(candidate.opening)
          )}
        </div>
      </div>
      {critic && pair && (
        <div
          className={'friend-opinion tone-' + critic.role}
          aria-label={critic.name + '의 의견'}
        >
          {emphasis(challenge ?? '')}
        </div>
      )}
    </>
  );
}
function Reply({ text, heard }: { text: string; heard: boolean }) {
  const typed = useTyping(heard ? '' : text);
  return <>{emphasis(heard ? text : typed)}</>;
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
  const [index, setIndex] = useState(0),
    [finished, setFinished] = useState(review),
    [paused, setPaused] = useState(false);
  const [critic, setCritic] = useState<Presentation>(),
    [seen, setSeen] = useState<string[]>([]),
    [replay, setReplay] = useState(false);
  const picker = useRef<HTMLDialogElement>(null),
    touch = useRef(0);
  useEffect(() => {
    if (finished || paused || !plans.length) return;
    const timer = setTimeout(() => {
      if (index === plans.length - 1) setFinished(true);
      else setIndex(index + 1);
    }, 3500);
    return () => clearTimeout(timer);
  }, [finished, paused, index, plans.length]);
  if (!plans.length) return <p>아직 준비된 배분안이 없어요.</p>;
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
    setSeen((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setCritic(other);
  }
  return (
    <section
      className={'friends payday-with-action tone-' + p.role}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 60) move(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="friend-progress">
        {plans.map((v, i) => (
          <i key={v.role} className={i <= index ? 'filled' : ''} />
        ))}
      </div>
      <div className="friend-tools">
        {finished ? (
          '세 친구의 발표가 끝났어요. 의견을 비교해 보세요.'
        ) : (
          <>
            <button onClick={() => setPaused(!paused)}>
              {paused ? '이어서 보기' : '일시정지'}
            </button>
            <button
              onClick={() => {
                setIndex(plans.length - 1);
                setFinished(true);
              }}
            >
              발표 건너뛰기
            </button>
          </>
        )}
      </div>
      <div className="friend-center">
        <h1>
          {p.title} <em>{p.highlight}</em>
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
          <div>
            <b>좋은 점</b> {p.advantage}
          </div>
          <div>
            <b>감수할 점</b> {p.drawback}
          </div>
        </div>
        <Conversation
          key={p.role + (critic?.role ?? '')}
          candidate={p}
          critic={critic}
          heard={replay}
        />
      </div>
      <div className="friend-peers">
        {finished && !critic && (
          <small>
            {others.map((v) => v.name).join('랑 ')}의 의견도 들어볼까요?
          </small>
        )}
        {others.map((o) => (
          <button
            disabled={!finished}
            aria-pressed={critic === o}
            key={o.role}
            onClick={() => opinion(o)}
          >
            <img src={o.image} alt="" />
            {o.name}
          </button>
        ))}
      </div>
      <div className="friend-nav">
        <button
          disabled={!finished || index === 0}
          aria-label="이전 배분안"
          onClick={() => move(index - 1)}
        >
          ‹
        </button>
        {plans.map((v, i) => (
          <i key={v.role} className={i === index ? 'filled' : ''} />
        ))}
        <button
          disabled={!finished || index === plans.length - 1}
          aria-label="다음 배분안"
          onClick={() => move(index + 1)}
        >
          ›
        </button>
      </div>
      <div className="payday-action">
        <Button
          disabled={!finished}
          onClick={() => picker.current?.showModal()}
        >
          배분안 선택하기
        </Button>
      </div>
      <dialog ref={picker} className="friend-picker" aria-label="배분안 선택">
        <h2>어떤 배분안을 선택할까요?</h2>
        {plans.map(
          (v, i) =>
            i !== excluded && (
              <Button
                key={v.role}
                variant="secondary"
                onClick={() => {
                  picker.current?.close();
                  onSelect(i);
                }}
              >
                {v.name} · {v.highlight}
              </Button>
            ),
        )}
        <button onClick={() => picker.current?.close()}>닫기</button>
      </dialog>
    </section>
  );
}
