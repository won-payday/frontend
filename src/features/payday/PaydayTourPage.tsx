import { useEffect, useRef, useState, type UIEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import doojiArt from '../../assets/characters/dooji.svg';
import puddingArt from '../../assets/characters/pudding.svg';
import wibeeArt from '../../assets/characters/wibee.svg';
import { formatWon } from '../../utils/format';
import '../../styles/payday-intro.css';

// 서비스 소개(미리보기) 전용 예시 값. 서버 데이터가 아니라 목업의 시연 시나리오(월급 3,200,000원)를 옮겨 둔 고정 문구다.
const DEMO = {
  salary: 3200000,
  creditedLabel: '11월 25일 · 우리기획 급여 입금',
  transfers: [
    { name: '적금 납입', account: '우리 자유적금 · 2094', amount: 664786 },
    { name: '증권계좌 입금', account: '우리투자증권 · 6582', amount: 243214 },
  ],
};

const PLAN_ROWS = [
  { name: '통장에 유지', color: '#0067ac' },
  { name: '대출 상환', color: '#5b5bd6' },
  { name: '예·적금', color: '#1eb7e9' },
  { name: '투자계좌', color: '#f08a3c' },
] as const;

const FRIENDS = [
  { key: 'pudding', name: '푸딩', value: '안전', art: puddingArt, percents: [52, 18, 30, 0], line: '저는 200,000원은 통장에 남겨두고 싶어요. 갑자기 쓸 일이 생겨도 적금부터 깨진 않게요.' },
  { key: 'wibee', name: '위비', value: '효율', art: wibeeArt, percents: [46, 24, 22, 8], line: '제 안은 600,000원을 수수료가 면제되는 날 갚아요. 같은 돈이라도 날짜를 잘 고르면 아낄 수 있거든요.' },
  { key: 'dooji', name: '두지', value: '성장', art: doojiArt, percents: [46, 6, 6, 42], line: '난 모을 돈부터 정했어. 투자계좌에 1,348,000원! 언제 매수할지는 돈을 옮긴 뒤에 정해도 돼.' },
] as const;

const SLIDES = [
  { title: ['월급이 들어오면', '먼저 알려드려요'], desc: ['급여통장에 월급이 들어오면 알림을 눌러', '이번에 들어온 월급을 확인하세요.'] },
  { title: ['세 AI 친구가 살펴보고', '월급 배분을 의논해요'], desc: ['입출금·대출상환·저축투자 상황을 보고', '푸딩, 위비, 두지가 각자의 배분안을 설명해요.'] },
  { title: ['내가 고른 계획으로', '실행까지 한 번에'], desc: ['계좌별 금액을 확인하고 실행해요.', '얼마나 마쳤는지 바로 보여드려요.'] },
] as const;

const reduceMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number, timers: number[]) => new Promise<void>((resolve) => { timers.push(window.setTimeout(resolve, ms)); });

/** 금액 0원 → 목표 금액으로 올라가는 연출(보여주기용). 동작 줄이기 설정이면 바로 최종 값을 보여준다.
 *  장면에 들어올 때마다 컴포넌트를 새로 그리므로(key) 시작 값은 useState 초기값으로 정한다. */
function useCountUp(target: number, active: boolean) {
  const [value, setValue] = useState(() => (active && !reduceMotion() ? 0 : target));
  useEffect(() => {
    if (!active || reduceMotion()) return;
    let raf = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / 800);
        setValue(Math.round((target * (1 - (1 - k) ** 3)) / 1000) * 1000);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, 1000);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [target, active]);
  return value;
}

function Speech({ text }: { text: string }) {
  return <>{text.split(/([0-9][0-9,]*원)/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}

function SalaryPreview({ active }: { active: boolean }) {
  const amount = useCountUp(DEMO.salary, active);
  const [tapping, setTapping] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timers: number[] = [];
    void (async () => { await wait(350, timers); setTapping(true); await wait(800, timers); setTapping(false); })();
    return () => { timers.forEach(clearTimeout); };
  }, [active]);

  return (
    <div className="tour-pv tour-pv--center" role="img" aria-label={`월급 입금 알림 미리보기: 월급이 입금됐어요, ${formatWon(DEMO.salary)}`}>
      <div className={`tour-card tour-push tour-1a${tapping ? ' is-tap' : ''}`}>
        <div className="tour-push-top"><span className="tour-app">W</span><b>우리WON뱅킹</b><small>방금</small></div>
        <strong>월급이 입금됐어요!</strong>
        <p>이번 달 월급을 나눠볼까요?</p>
      </div>
      <span className="tour-arrow tour-1b" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="#9cc8ea" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 6 8 10.5 12.5 6" /></svg>
      </span>
      <div className="tour-card tour-salary tour-1b">
        <small>{DEMO.creditedLabel}</small>
        <div className="tour-pay">
          <div><span>입금 금액</span><b className="tour-big">{formatWon(amount)}</b></div>
          <img src={wibeeArt} alt="" />
        </div>
        <span className="tour-mini tour-1c">내 월급 나눠 보기</span>
      </div>
    </div>
  );
}

function MeetingPreview({ active }: { active: boolean }) {
  const [current, setCurrent] = useState(0);
  const [tapKey, setTapKey] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const friendsRef = useRef<HTMLDivElement>(null);
  /** 친구 버튼을 눌러 그 버튼이 목록에서 빠질 때, 포커스를 남은 친구 버튼으로 옮겨야 하는지 */
  const refocus = useRef(false);

  // 누른 친구는 발표자로 올라가며 버튼 목록에서 빠지므로, 키보드 포커스를 남은 첫 친구 버튼으로 옮긴다.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    friendsRef.current?.querySelector('button')?.focus();
  }, [current]);

  useEffect(() => {
    if (!active || picked) return;
    const timers: number[] = [];
    let alive = true;
    void (async () => {
      let i = 0;
      while (alive) {
        await wait(2300, timers);
        const next = FRIENDS[(i + 1) % FRIENDS.length];
        setTapKey(next.key);
        await wait(800, timers);
        if (!alive) return;
        setTapKey(null);
        i = (i + 1) % FRIENDS.length;
        setCurrent(i);
      }
    })();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [active, picked]);

  const friend = FRIENDS[current];
  return (
    <div className={`tour-pv tour-tone-${friend.key}`}>
      <div className="tour-card tour-plan tour-seq">
        <div className="tour-plan-head" key={`head-${friend.key}`}>
          <img className="tour-face tour-fade" src={friend.art} alt="" />
          <div className="tour-who tour-fade">
            <span><b>{friend.name}</b> · {friend.value} 중심</span>
            <strong>{friend.name}의 월급 배분안</strong>
          </div>
          <div className="tour-total"><small>이번에 나눌 월급</small><b>{formatWon(DEMO.salary)}</b></div>
        </div>
        <div className="tour-bar" aria-hidden="true">
          {PLAN_ROWS.map((row, k) => <i key={row.name} style={{ background: row.color, flexGrow: friend.percents[k], minWidth: friend.percents[k] ? 4 : 0 }} />)}
        </div>
        <ul className="tour-rows tour-fade" key={`rows-${friend.key}`}>
          {PLAN_ROWS.map((row, k) => (
            <li key={row.name} className={friend.percents[k] ? undefined : 'is-zero'}>
              <i style={{ background: row.color }} /><span>{row.name}</span><b>{friend.percents[k]}%</b>
            </li>
          ))}
        </ul>
      </div>
      <div className="tour-talk tour-seq">
        <div className="tour-speaker" aria-hidden="true">
          <span className="tour-chair"><i /></span>
          <img className="tour-fade" key={`sp-${friend.key}`} src={friend.art} alt="" />
        </div>
        <div className="tour-bubble tour-fade" key={`bubble-${friend.key}`} aria-live="polite">
          <div className="tour-bubble-head"><b>{friend.name}</b>의 발표</div>
          <p><Speech text={friend.line} /></p>
        </div>
        {/* 키보드 포커스가 들어오면 자동 넘김을 멈춰, 고르는 도중에 버튼이 바뀌지 않게 한다 */}
        <div className="tour-friends" ref={friendsRef} onFocusCapture={() => { setPicked(true); setTapKey(null); }}>
          {FRIENDS.filter((f) => f.key !== friend.key).map((f) => (
            <button
              key={f.key}
              type="button"
              className={`tour-friend tour-tone-${f.key}${tapKey === f.key ? ' is-tap' : ''}`}
              aria-label={`${f.name}의 배분안 보기`}
              onClick={(e) => {
                setPicked(true);
                setTapKey(null);
                // 키보드로 눌렀을 때만(포커스가 이 버튼에 있을 때) 포커스를 옮긴다
                refocus.current = document.activeElement === e.currentTarget;
                setCurrent(FRIENDS.indexOf(f));
              }}
            >
              <span><img src={f.art} alt="" /></span>
              <small>{f.name}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExecutionPreview({ active }: { active: boolean }) {
  const [done, setDone] = useState(0);
  const [tapIndex, setTapIndex] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const timers: number[] = [];
    let alive = true;
    void (async () => {
      for (let i = 0; i < DEMO.transfers.length; i += 1) {
        await wait(650, timers);
        setTapIndex(i);
        await wait(800, timers);
        if (!alive) return;
        setTapIndex(null);
        setDone(i + 1);
      }
    })();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [active]);

  return (
    <div className="tour-pv tour-pv--center">
      <section className="tour-card tour-exec">
        <small>이번 달 실행 현황</small>
        <h3>실행 완료 <b>{done}</b> / {DEMO.transfers.length}건</h3>
        <progress value={done} max={DEMO.transfers.length} aria-label="실행 진행률" />
      </section>
      {DEMO.transfers.map((t, i) => (
        <div className="tour-transfer" key={t.name}>
          <div><small>{t.name}</small><strong>{formatWon(t.amount)}</strong><small>{t.account}</small></div>
          <span className={`tour-action${tapIndex === i ? ' is-tap' : ''}`}>{i < done ? '완료' : '실행하기'}</span>
        </div>
      ))}
    </div>
  );
}

const PREVIEWS = [SalaryPreview, MeetingPreview, ExecutionPreview];

export function PaydayTourPage({ entryPath = '/payday/consent' }: { entryPath?: string }) {
  const navigate = useNavigate();
  const railRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [visit, setVisit] = useState(0);
  const targetIndex = useRef<number | null>(null);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const settle = () => {
      if (targetIndex.current !== null && (!rail.clientWidth || Math.abs(rail.scrollLeft - targetIndex.current * rail.clientWidth) > 2)) return;
      targetIndex.current = null;
      if (rail.clientWidth) setIndex(Math.max(0, Math.min(SLIDES.length - 1, Math.round(rail.scrollLeft / rail.clientWidth))));
    };
    rail.addEventListener('scrollend', settle);
    const resize = () => { if (targetIndex.current !== null && rail.clientWidth) rail.scrollTo({ left: targetIndex.current * rail.clientWidth, behavior: 'instant' }); };
    window.addEventListener('resize', resize);
    return () => { rail.removeEventListener('scrollend', settle); window.removeEventListener('resize', resize); };
  }, []);

  function show(i: number) {
    if (i === index) return;
    setIndex(i);
    setVisit((v) => v + 1);
  }

  function onScroll(e: UIEvent<HTMLDivElement>) {
    const rail = e.currentTarget;
    if (!rail.clientWidth) return;
    const next = Math.max(0, Math.min(SLIDES.length - 1, Math.round(rail.scrollLeft / rail.clientWidth)));
    if (targetIndex.current !== null) {
      if (Math.abs(rail.scrollLeft - targetIndex.current * rail.clientWidth) <= 2) targetIndex.current = null;
      return;
    }
    show(next);
  }

  function goTo(i: number) {
    const rail = railRef.current;
    targetIndex.current = rail?.clientWidth ? i : null;
    show(i);
    if (rail?.scrollTo) rail.scrollTo({ left: i * rail.clientWidth, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }

  return (
    <div className="payday-scope tour">
      <div ref={railRef} className="tour-rail" tabIndex={0} aria-label="페이데이 서비스 소개" onScroll={onScroll} onPointerDown={() => { targetIndex.current = null; }} onWheel={() => { targetIndex.current = null; }} onKeyDown={() => { targetIndex.current = null; }}>
        {SLIDES.map((slide, i) => {
          const Preview = PREVIEWS[i];
          const active = i === index;
          return (
            <article key={slide.title[1]} className={`tour-slide${active ? ' is-on' : ''}`} aria-label={`${i + 1} / ${SLIDES.length}`} aria-hidden={!active} inert={!active}>
              <h1>{slide.title[0]}<br />{slide.title[1]}</h1>
              {/* 장면에 들어올 때마다 새로 그려서 연출을 처음부터 다시 보여준다 */}
              <div className="tour-media"><Preview key={active ? `on-${visit}` : 'off'} active={active} /></div>
              <p>{slide.desc[0]}<br />{slide.desc[1]}</p>
            </article>
          );
        })}
      </div>
      <div className="tour-dots">
        {SLIDES.map((slide, i) => (
          <button key={slide.title[1]} type="button" aria-label={`${i + 1}번째 소개 보기`} aria-current={i === index} onClick={() => goTo(i)} />
        ))}
      </div>
      <div className="payday-cta payday-cta--plain">
        {/* 마지막 장면 전까지는 다음 장면으로, 마지막 장면에서 약관 동의로 이동 */}
        <button className="button button--primary pd-primary" onClick={() => index < SLIDES.length - 1 ? goTo(index + 1) : navigate(entryPath)} type="button">{index < SLIDES.length - 1 ? '다음' : '약관 동의하기'}</button>
      </div>
    </div>
  );
}
