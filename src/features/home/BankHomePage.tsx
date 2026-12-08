import { SkeletonBlock } from '../../components/ui/Skeleton';
import { ToastNotice } from '../../components/ui/ToastNotice';
import { useTransientNotice } from '../../hooks/useTransientNotice';
import { formatWon } from '../../utils/format';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '../../app/SessionContext';
import { getHomeAccounts, type HomeAccount } from '../../api/home';
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Eye,
  EyeOff,
  Gift,
  Landmark,
  Pause,
  Play,
  Snowflake,
  X,
} from 'lucide-react';

// Add images under public/images/home and set their public URLs here.
const homeImageSources = {
  winterHero: '',
  paydayEvent: '/payday/wibee-saving.png',
  calendarEvent: '/payday/iu-calender.png',
};

const homeEvents = [
  {
    title: '이번 월급, 어떻게 나눌까?',
    description: '우리WON 페이데이와 함께\n생활비와 저축을 나눠봐요!',
    image: homeImageSources.paydayEvent,
    fallback: <Gift size={42} strokeWidth={1.5} />,
  },
  {
    title: '아이유 탁상용 캘린더 증정',
    description: '신년 달력과 함께\n2027년 금전운 드려요!',
    image: homeImageSources.calendarEvent,
    fallback: <CalendarDays size={44} strokeWidth={1.5} />,
  },
];

function HomeImageSlot({
  src,
  alt,
  className,
  fallback,
}: {
  src: string;
  alt: string;
  className: string;
  fallback: ReactNode;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className={`home-image-slot ${className}${!src || imageFailed ? ' home-image-slot--placeholder' : ''}`}>
      {src && !imageFailed ? (
        <img draggable={false} src={src} alt={alt} onError={() => setImageFailed(true)} />
      ) : (
        <div className="home-image-fallback" role="img" aria-label={`${alt} 이미지 위치`}>
          {fallback}
        </div>
      )}
    </div>
  );
}

type HomeAccountService = (signal?: AbortSignal) => Promise<{ accounts: HomeAccount[] }>;

export function BankHomePage({ mockAccounts }: { mockAccounts?: HomeAccountService } = {}) {
  const { liveAuth, userId, publicDemo } = useSession();
  // 공개 체험에서 실제 계좌 API로 자동 대체하지 않는다.
  const canRead = publicDemo ? Boolean(mockAccounts && userId) : liveAuth === true && Boolean(userId);
  const accounts = useQuery({
    queryKey: ['home', 'accounts', publicDemo ? 'demo' : 'real', userId],
    queryFn: ({ signal }) => {
      if (publicDemo) {
        if (!mockAccounts) throw new Error('체험 계좌 정보가 준비되지 않았어요.');
        return mockAccounts(signal);
      }
      return getHomeAccounts(signal);
    },
    enabled: canRead,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const account = accounts.data?.accounts[0];
  const [showNotice, setShowNotice] = useState(true);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [activeEvent, setActiveEvent] = useState(0);
  const [eventPaused, setEventPaused] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const [eventHovered, setEventHovered] = useState(false);
  const [eventFocused, setEventFocused] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const { notice, show: showNoticeMessage } = useTransientNotice(2200);
  const event = homeEvents[activeEvent];
  const groupListRef = useRef<HTMLDivElement>(null);

  // 표시 전용: 처음 보일 때 '보험'·'캐피탈' 카드가 화면 가운데 오도록 가로 스크롤 시작 위치만 맞춘다.
  useLayoutEffect(() => {
    const list = groupListRef.current;
    const first = list?.querySelector<HTMLElement>('.home-group-service--insurance');
    if (!list || !first) return;
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    const peek = parseFloat(getComputedStyle(list).getPropertyValue('--group-peek')) || 0;
    list.scrollLeft += first.getBoundingClientRect().left - list.getBoundingClientRect().left - peek - gap;
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMotion = (event: MediaQueryListEvent) => { if (event.matches) setEventPaused(true); };
    motion?.addEventListener?.('change', onMotion);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      motion?.removeEventListener?.('change', onMotion);
    };
  }, []);

  useEffect(() => {
    if (eventPaused || eventHovered || eventFocused || !pageVisible) return undefined;
    const timer = window.setTimeout(() => {
      setActiveEvent((current) => (current + 1) % homeEvents.length);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [eventPaused, eventHovered, eventFocused, pageVisible, activeEvent]);

  const moveEvent = (direction: number) => {
    setActiveEvent((current) => (current + direction + homeEvents.length) % homeEvents.length);
  };

  const showFeatureNotice = (feature: string) => {
    showNoticeMessage(`${feature} 기능은 이 화면에서 제공하지 않아요.`);
  };

  return (
    <div className="bank-home-page">
      <div className="home-campaign-area">
        {showNotice && (
          <div className="home-event-notice">
            <span className="home-event-notice-icon"><Gift size={19} strokeWidth={1.8} /></span>
            <p>겨울 이벤트와 새로운 혜택을 확인해 보세요.</p>
            <button type="button" aria-label="이벤트 안내 닫기" onClick={() => setShowNotice(false)}>
              <X size={18} />
            </button>
          </div>
        )}
        <section className="home-seasonal-hero" aria-label="겨울 프로모션">
          <HomeImageSlot
            src={homeImageSources.winterHero}
            alt="겨울 프로모션 배너"
            className="home-seasonal-image"
            fallback={<Snowflake size={108} strokeWidth={0.9} />}
          />
          <div className="home-seasonal-copy">
            <span>WOORI WINTER</span>
            <h1>따뜻한 겨울,<br />WON과 함께</h1>
            <p>겨울을 더 따뜻하게 채우는 소식을 만나보세요.</p>
          </div>
          <div className="home-seasonal-pagination" aria-hidden="true">
            <i className="is-active" />
            <i />
            <i />
          </div>
        </section>
      </div>

      <section className="home-account-section" aria-label="대표 계좌">
        <div className="home-account-controls">
          <button type="button" onClick={() => showFeatureNotice('홈 계좌 설정')}>
            <Landmark size={16} /> 홈계좌설정
          </button>
          <button type="button" disabled={!account || accounts.isError} onClick={() => setBalanceVisible((visible) => !visible)}>
            {balanceVisible ? <Eye size={16} /> : <EyeOff size={16} />}
            {balanceVisible ? '잔액숨김' : '잔액보기'}
          </button>
        </div>

        {!canRead ? (
          <article className="home-account-card"><p>계좌 정보를 확인할 수 없어요.</p></article>
        ) : accounts.isPending ? (
          <article className="home-account-card home-account-card--skeleton" role="status" aria-label="계좌 정보를 불러오는 중이에요.">
            <span className="visually-hidden">계좌 정보를 불러오는 중이에요.</span>
            <div className="home-account-card-heading" aria-hidden="true">
              <span className="home-account-icon"><SkeletonBlock width={36} height={36} round /></span>
              <div className="home-account-identity"><SkeletonBlock width="72%" height={22} /><SkeletonBlock width="60%" height={19} /></div>
              <SkeletonBlock width={18} height={24} />
            </div>
            <div className="home-account-balance" aria-hidden="true"><SkeletonBlock width="68%" height={29} /></div>
          </article>
        ) : accounts.isError ? (
          <article className="home-account-card" role="alert">
            <p>계좌 정보를 불러오지 못했어요.</p>
            <button className="button button--secondary" type="button" disabled={accounts.isFetching} aria-busy={accounts.isFetching} onClick={() => void accounts.refetch()}>{accounts.isFetching ? '다시 불러오는 중…' : '다시 시도'}</button>
          </article>
        ) : !account ? (
          <article className="home-account-card"><p>보유한 입출금 계좌가 없어요.</p></article>
        ) : <article className="home-account-card">
          <div className="home-account-card-heading">
            <span className="home-account-icon"><Landmark size={22} strokeWidth={1.8} /></span>
            <div className="home-account-identity">
              <p>우리은행</p>
              <h2>{account.productName ?? '계좌명 미확인'}</h2>
              <span className="home-account-number">{account.maskedNumber ? `우리 ${account.maskedNumber}` : '계좌번호 미확인'}</span>
            </div>
            <button className="home-account-settings" type="button" aria-label="계좌 설정" onClick={() => showFeatureNotice('계좌 설정')}>
              <span aria-hidden="true">···</span>
            </button>
          </div>
          <div className="home-account-balance">
            <span>계좌 잔액</span>
            <strong>{!balanceVisible ? '•••••••원' : account.balanceKrw === null ? '잔액 미확인' : formatWon(account.balanceKrw)}</strong>
          </div>
        </article>}
        <button className="home-all-accounts" type="button" onClick={() => showFeatureNotice('전체 계좌 보기')}>
          전체계좌보기 <ChevronRight size={17} />
        </button>
      </section>

      <section className="home-feature-carousel" data-event={activeEvent === 0 ? 'payday' : 'calendar'} aria-label="이벤트 및 추천 서비스"
        onPointerEnter={pointer => { if (pointer.pointerType === 'mouse') setEventHovered(true); }}
        onPointerLeave={pointer => { if (pointer.pointerType === 'mouse') setEventHovered(false); }}
        onFocus={event => { if (event.target.matches(":focus-visible")) setEventFocused(true); }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setEventFocused(false); }}>
        <div className="home-feature-copy">
          <h2>{event.title}</h2>
          <p>{event.description}</p>
        </div>
        <HomeImageSlot
          key={event.image}
          src={event.image}
          alt={event.title}
          className="home-feature-image"
          fallback={event.fallback}
        />
        <div className="home-carousel-controls">
          <button type="button" aria-label="이전 이벤트" onClick={() => moveEvent(-1)}>
            <ChevronLeft size={17} />
          </button>
          <span aria-label={`이벤트 ${activeEvent + 1} / ${homeEvents.length}`}>{activeEvent + 1} / {homeEvents.length}</span>
          <button type="button" aria-label="다음 이벤트" onClick={() => moveEvent(1)}>
            <ChevronRight size={17} />
          </button>
          <button
            type="button"
            aria-label={eventPaused ? '이벤트 자동 넘김 재생' : '이벤트 자동 넘김 정지'}
            onClick={() => {
              if (eventPaused) setEventFocused(false);
              setEventPaused(!eventPaused);
            }}
          >
            {eventPaused ? <Play size={15} fill="currentColor" /> : <Pause size={15} />}
          </button>
        </div>
      </section>

      <section className="home-recommendations">
        <div className="home-section-heading">
          <h2>추천서비스</h2>
          <button type="button" aria-label="추천 서비스 더 보기" onClick={() => showFeatureNotice('추천 서비스')}>
            <ChevronRight size={19} />
          </button>
        </div>
        <div className="home-recommendation-list">
          <article className="home-recommendation-card home-recommendation-card--stack" aria-label="추천 서비스 모음">
            <Link className="home-stack-row" to="/payday/intro">
              <span className="home-stack-icon"><img draggable={false} src="/payday/home-icon-payday.png" alt="" aria-hidden="true" /></span>
              <span className="home-stack-copy"><strong>우리WON 페이데이</strong><small>세 친구와 이번 달 월급 나누기</small></span>
            </Link>
            <div className="home-stack-row">
              <span className="home-stack-icon"><img draggable={false} src="/payday/home-icon-exchange.png" alt="" aria-hidden="true" /></span>
              <span className="home-stack-copy"><strong>환전주머니</strong><small>여행 환전을 손쉽게 준비하기</small></span>
            </div>
            <div className="home-stack-row">
              <span className="home-stack-icon"><img draggable={false} src="/payday/home-icon-pension.png" alt="" aria-hidden="true" /></span>
              <span className="home-stack-copy"><strong>퇴직연금 한눈에</strong><small>수수료없는 퇴직연금 알아보기</small></span>
            </div>
          </article>
          <article className="home-recommendation-card home-recommendation-card--stack" aria-label="생활 서비스 모음">
            <div className="home-stack-row">
              <span className="home-stack-icon"><img draggable={false} src="/payday/home-icon-wallet.png" alt="" aria-hidden="true" /></span>
              <span className="home-stack-copy"><strong>우리WON지갑</strong><small>내 지갑을 한눈에 확인하기</small></span>
            </div>
            <div className="home-stack-row">
              <span className="home-stack-icon"><img draggable={false} src="/payday/home-icon-coupon.png" alt="" aria-hidden="true" /></span>
              <span className="home-stack-copy"><strong>쿠폰함</strong><small>모바일 쿠폰 모아보기</small></span>
            </div>
            <div className="home-stack-row">
              <span className="home-stack-icon"><img draggable={false} src="/payday/home-icon-atm.png" alt="" aria-hidden="true" /></span>
              <span className="home-stack-copy"><strong>ATM 출금</strong><small>카드 없이 현금 찾기</small></span>
            </div>
          </article>
        </div>
      </section>

      <section className="home-group-services">
        <div className="home-section-heading">
          <h2>우리금융그룹 서비스</h2>
          <button type="button" aria-label="우리금융그룹 서비스 더 보기" onClick={() => showFeatureNotice('그룹 서비스')}>
            <ChevronRight size={19} />
          </button>
        </div>
        <div className="home-group-service-list" ref={groupListRef}>
          <div><span className="home-group-service-icon home-group-service-icon--blue"><Building2 size={22} /></span><strong>증권</strong><small>새로운 투자의 시작</small></div>
          <div><span className="home-group-service-icon home-group-service-icon--pink"><Landmark size={22} /></span><strong>저축은행</strong><small>나에게 꼭 맞는 대출</small></div>
          <div className="home-group-service--insurance"><img draggable={false} className="home-group-service-art" src="/payday/group-insurance.png" alt="" aria-hidden="true" /><strong>보험</strong><small>나를 지켜주는<br />든든한 보장</small></div>
          <div className="home-group-service--capital"><img draggable={false} className="home-group-service-art" src="/payday/group-capital.png" alt="" aria-hidden="true" /><strong>캐피탈</strong><small>내 자동차<br />대출 한도</small></div>
          <div><span className="home-group-service-icon home-group-service-icon--gold"><CircleDollarSign size={22} /></span><strong>꿀머니</strong><small>우리금융그룹 통합 포인트</small></div>
        </div>
      </section>

      <section className="home-news">
        <span className="home-news-badge">공지</span>
        <p><strong>우리WON 페이데이 서비스 오픈 안내</strong></p>
        <ChevronRight size={17} />
      </section>

      {/* 화면 낭독기가 안내를 놓치지 않도록 알림 영역은 항상 두고 내용만 바꾼다. */}
      <ToastNotice message={notice} />
    </div>
  );
}
