import './home-menu-layout.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRightLeft,
  BadgePercent,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  FileText,
  Gift,
  Headset,
  Landmark,
  Pin,
  Search,
  ShieldCheck,
  Smartphone,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from '../../app/SessionContext';
import { DEMO_STORAGE_PREFIX } from '../../app/demoSession';

const paydayService = '우리WON 페이데이';
const paydayPath = '/payday/intro';

type MenuHistory = { recentServices: string[]; isFavorite: boolean };
const defaultMenuHistory = (): MenuHistory => ({ recentServices: [paydayService], isFavorite: true });

function menuHistoryKey(userId?: string) {
  return 'payday-menu-history:' + (userId ?? 'preview');
}

function readMenuHistory(key: string): MenuHistory {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const value = JSON.parse(raw) as Partial<MenuHistory>;
      if (Array.isArray(value.recentServices) && typeof value.isFavorite === 'boolean') {
        return { recentServices: value.recentServices.filter(item => item === paydayService), isFavorite: value.isFavorite };
      }
    }
  } catch { /* 저장소 접근 제한 시 기존 초기값 사용 */ }
  return defaultMenuHistory();
}

function saveMenuHistory(key: string, value: MenuHistory) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* 현재 화면 상태는 유지 */ }
}

const quickLinks = [
  { icon: <ShieldCheck size={21} strokeWidth={1.8} />, label: '인증/보안' },
  { icon: <FileText size={21} strokeWidth={1.8} />, label: '증명서/서류' },
  { icon: <CircleDollarSign size={21} strokeWidth={1.8} />, label: '환전주머니' },
  { icon: <Headset size={21} strokeWidth={1.8} />, label: '전담직원' },
];

const categories = [
  { id: 'transfer', label: '이체/출금', icon: <ArrowRightLeft size={15} />, items: ['즉시/예약이체', '다건이체', '자동이체 등록/관리', '이체내역조회', '이체관리', '더치페이'] },
  { id: 'accounts', label: '계좌조회/관리', icon: <Landmark size={15} />, items: ['전체계좌조회', '해지계좌조회', '계좌통합관리서비스', '대출관리', '퇴직연금관리', '청약관리', '휴면예금/보험금 찾기', '연금 수급계좌 변경', '오픈뱅킹관리', '마이데이터관리'] },
  { id: 'foreign', label: '외화/해외', icon: <CircleDollarSign size={15} />, items: ['환전주머니', '외화통장', '해외송금', '환율조회', '외화예금'] },
  { id: 'bills', label: '공과금/세금', icon: <FileText size={15} />, items: ['공과금 납부', '지방세', '아파트 관리비', '국세 납부'] },
  { id: 'products', label: '상품', icon: <ShoppingBag size={15} />, items: ['ISA', '외화상품', '골드/실버', '보험', '개인사업자', '노란우산', '우리금융그룹'] },
  { id: 'cards', label: '카드', icon: <CreditCard size={15} />, items: ['우리카드 둘러보기', '우리카드 이용내역/관리', '대학학생증카드 발급', '삼성카드 둘러보기'] },
  { id: 'benefits', label: '혜택', icon: <BadgePercent size={15} />, items: ['이벤트', '쿠폰/혜택', '꿀머니', '우리WON멤버스'] },
  {
    id: 'convenience',
    label: '편의 서비스',
    icon: <Sparkles size={15} />,
    items: [
      paydayService,
      '우리WON모바일',
      '우리WON지갑',
      '모바일 신분증',
      '투디문 공연예매',
      '모바일 차용증',
      'WON하는 부동산',
      '세금돌려받기',
      '전월세 AI지킴이',
      '상가오피스 AI지킴이',
      '부동산매매 AI진단기',
      '부동산 AI가이드',
      'WON 아르떼 갤러리',
      '우리WON페이',
      '우리제로페이',
    ],
  },
];

const searchTerms = [
  { title: paydayService, path: `편의 서비스 › ${paydayService}`, aliases: ['페이데이', paydayService, 'payday', '월급', '월급 관리', '월급 배분', '급여 분석', '금융 캘린더', '배분 이력'] },
];

function MenuLink({ label, onSelect }: { label: string; onSelect: (label: string) => void }) {
  if (label === paydayService) {
    return (
      <Link className="menu-link menu-link--featured" to={paydayPath} onClick={() => onSelect(label)}>
        <span>{label}</span>
      </Link>
    );
  }
  return (
    <button className="menu-link" type="button" onClick={() => onSelect(label)}>
      <span>{label}</span>
    </button>
  );
}

export function MenuPage() {
  const [activeCategory, setActiveCategory] = useState('transfer');
  const { userId, publicDemo } = useSession();
  const historyKey = publicDemo ? DEMO_STORAGE_PREFIX + 'menu-history' : menuHistoryKey(userId);
  const [menuHistory, setMenuHistory] = useState(() => readMenuHistory(historyKey));
  const { recentServices, isFavorite } = menuHistory;
  function updateMenuHistory(next: MenuHistory) {
    saveMenuHistory(historyKey, next);
    setMenuHistory(next);
  }
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [showCategoryBar, setShowCategoryBar] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const searchRef = useRef<HTMLDivElement | null>(null);
  const categoryButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const categoryTabsRef = useRef<HTMLDivElement | null>(null);
  const visibleServices = [...new Set([...recentServices, ...(isFavorite ? [paydayService] : [])])];

  useLayoutEffect(() => {
    function updateCategory() {
      const firstSection = sectionRefs.current.transfer;
      const search = searchRef.current;
      if (!firstSection || !search) return;

      const readingLine = search.getBoundingClientRect().bottom + 66;
      const visible = firstSection.getBoundingClientRect().top <= readingLine;
      setShowCategoryBar(visible);
      if (!visible) {
        setCategoriesExpanded(false);
        setActiveCategory(categories[0].id);
        return;
      }

      const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
      let current: string = categories[0].id;
      for (const { id } of categories) {
        const section = sectionRefs.current[id];
        if (section && section.getBoundingClientRect().top <= readingLine) current = id;
      }
      setActiveCategory(atBottom ? categories[categories.length - 1].id : current);
    }

    sectionRefs.current.convenience?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    updateCategory();
    window.addEventListener('scroll', updateCategory, { passive: true });
    window.addEventListener('resize', updateCategory);
    return () => {
      window.removeEventListener('scroll', updateCategory);
      window.removeEventListener('resize', updateCategory);
    };
  }, []);

  useEffect(() => {
    if (categoriesExpanded) return;
    const activeButton = categoryButtonRefs.current[activeCategory];
    const tabs = categoryTabsRef.current;
    if (!activeButton || !tabs) return;

    const activeRect = activeButton.getBoundingClientRect();
    const tabsRect = tabs.getBoundingClientRect();
    if (activeRect.left < tabsRect.left || activeRect.right > tabsRect.right - 24) {
      tabs.scrollTo?.({
        left: Math.max(0, tabs.scrollLeft + activeRect.left - tabsRect.left - (tabs.clientWidth - activeButton.offsetWidth) / 2),
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }, [activeCategory, categoriesExpanded]);

  function handleSelect(label: string) {
    if (label === paydayService) {
      // 이동은 Link가 처리하고, 여기서는 최근 이용만 갱신한다.
      updateMenuHistory({ isFavorite, recentServices: [label, ...recentServices.filter((service) => service !== label)].slice(0, 4) });
      return;
    }
    showNotice(`${label} 서비스는 시연 화면에서 제공되지 않아요.`);
  }

  function showNotice(message: string) {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2400);
  }

  function selectCategory(id: string) {
    setCategoriesExpanded(false);
    setActiveCategory(id);
    sectionRefs.current[id]?.scrollIntoView({ block: 'start' });
  }

  return (
    <section className="menu-page" aria-label="전체 메뉴">
      <div className="menu-search-sticky" ref={searchRef}>
        <Link className="menu-search-entry" to="/menu/search">
          <Search aria-hidden="true" size={22} />
          <span>메뉴, 상품 등을 검색해 보세요</span>
        </Link>
      </div>

      <section className="menu-recent" aria-label="최근 및 즐겨찾기">
        <div className="menu-recent-heading">
          <h2>최근/즐겨찾기</h2>
          <button onClick={() => showNotice('최근/즐겨찾기 더보기는 이번 시연에서 제공하지 않아요.')} type="button">더보기 <ChevronRight aria-hidden="true" size={16} /></button>
        </div>
        <div className="service-chips">
          {visibleServices.map((service) => (
            <span className="service-chip" key={service}>
              {service === paydayService && (
                <button
                  aria-label={isFavorite ? `${service} 즐겨찾기 해제` : `${service} 즐겨찾기 추가`}
                  aria-pressed={isFavorite}
                  className={isFavorite ? 'service-chip-pin is-favorite' : 'service-chip-pin'}
                  onClick={() => updateMenuHistory({ isFavorite: !isFavorite, recentServices })}
                  type="button"
                >
                  <Pin aria-hidden="true" fill={isFavorite ? 'currentColor' : 'none'} size={15} />
                </button>
              )}
              {service === paydayService ? (
                <Link className="service-chip-label" onClick={() => handleSelect(service)} to={paydayPath}>{service}</Link>
              ) : (
                <button className="service-chip-label" onClick={() => handleSelect(service)} type="button">{service}</button>
              )}
              <button
                aria-label={`최근/즐겨찾기 ${service} 삭제`}
                className="service-chip-remove"
                onClick={() => {
                  updateMenuHistory({ recentServices: recentServices.filter((item) => item !== service), isFavorite: service === paydayService ? false : isFavorite });
                }}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            </span>
          ))}
          {!visibleServices.length && <p className="empty-favorites">등록된 서비스가 없어요.</p>}
        </div>
      </section>

      <section className="menu-shortcuts" aria-label="바로가기">
        {quickLinks.map((item) => (
          <button key={item.label} onClick={() => showNotice(`${item.label} 서비스는 준비 중이에요.`)} type="button">
            <span aria-hidden="true">{item.icon}</span>{item.label}
          </button>
        ))}
      </section>

      <div className="menu-promo-cards">
        <button type="button" onClick={() => showNotice('모바일 신분증 서비스는 준비 중이에요.')}>
          <span className="menu-promo-icon"><Smartphone size={21} /></span>
          <span className="menu-promo-copy"><strong>모바일 신분증</strong><small>신분증 필요할 땐, 모바일 신분증으로</small></span>
          <span className="menu-promo-badge menu-promo-badge--new">새로나온</span>
        </button>
        <button type="button" onClick={() => showNotice('꿀머니 혜택은 준비 중이에요.')}>
          <span className="menu-promo-icon menu-promo-icon--point"><Gift size={21} /></span>
          <span className="menu-promo-copy"><strong>꿀머니 혜택</strong><small>꿀머니 확인하고, 그룹사 혜택도!</small></span>
          <span className="menu-promo-badge menu-promo-badge--popular">자주찾는</span>
        </button>
      </div>

      {showCategoryBar && (
      <div className={`menu-category-sticky${categoriesExpanded ? ' is-expanded' : ''}`}>
        <div className="menu-category-tabs" ref={categoryTabsRef} id="menu-category-tabs" role="group" aria-label="메뉴 분류 바로가기">
          {categories.map((item) => (
            <button
              aria-current={activeCategory === item.id ? 'location' : undefined}
              className={activeCategory === item.id ? 'category-tab is-active' : 'category-tab'}
              key={item.id}
              ref={(element) => { categoryButtonRefs.current[item.id] = element; }}
              onClick={() => selectCategory(item.id)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          aria-controls="menu-category-tabs"
          aria-expanded={categoriesExpanded}
          aria-label={categoriesExpanded ? '메뉴 분류 접기' : '메뉴 분류 펼치기'}
          className="menu-category-toggle"
          onClick={() => setCategoriesExpanded((expanded) => !expanded)}
          type="button"
        >
          <ChevronDown aria-hidden="true" size={16} />
        </button>
      </div>
      )}

      <div className="menu-category-sections">
        {categories.map((item) => (
          <section
            aria-labelledby={`${item.id}-title`}
            className="menu-category-panel"
            id={item.id}
            key={item.id}
            ref={(element) => {
              sectionRefs.current[item.id] = element;

            }}
          >
            <h2 id={`${item.id}-title`}><span className={`menu-category-icon menu-category-icon--${item.id}`}>{item.icon}</span>{item.label}</h2>
            <div className="menu-link-list">
              {item.items.map((label) => <MenuLink key={label} label={label} onSelect={handleSelect} />)}
            </div>
          </section>
        ))}
      </div>
      {/* 화면 낭독기가 안내를 놓치지 않도록 알림 영역은 항상 두고 내용만 바꾼다. */}
      <div role="status">{notice && <div className="toast-message">{notice}</div>}</div>
    </section>
  );
}

const recommendedTerms = ['페이데이', '우리WON 페이데이', '월급 관리', '월급 배분', '급여 분석', '금융 캘린더', '배분 이력'];
const knownSearchTerms = new Set([...recommendedTerms, ...searchTerms.flatMap(item => item.aliases)].map(term => term.toLocaleLowerCase('ko-KR')));

function readRecentSearches(key: string): string[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    if (Array.isArray(value)) return value.filter((term): term is string => typeof term === 'string' && knownSearchTerms.has(term.toLocaleLowerCase('ko-KR'))).slice(0, 8);
  } catch { /* storage unavailable */ }
  return [];
}

export function MenuSearchPage() {
  const { userId, publicDemo } = useSession();
  const historyKey = publicDemo ? DEMO_STORAGE_PREFIX + 'menu-search' : 'payday-menu-search:' + (userId ?? 'preview');
  const [recent, setRecent] = useState(() => readRecentSearches(historyKey));
  const [historyNotice, setHistoryNotice] = useState('');
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const normalized = query.trim().toLocaleLowerCase('ko-KR');
  const results = useMemo(() => {
    if (!normalized) return [];
    return searchTerms.filter((item) => item.aliases.some((term) => term.toLocaleLowerCase('ko-KR').includes(normalized) || normalized.includes(term.toLocaleLowerCase('ko-KR'))));
  }, [normalized]);

  function updateRecent(next: string[], deletionMessage?: string) {
    try {
      sessionStorage.setItem(historyKey, JSON.stringify(next));
      setRecent(next);
      setHistoryNotice(deletionMessage ?? '');
    } catch {
      setHistoryNotice(deletionMessage ? '검색 기록을 삭제하지 못했어요. 다시 시도해 주세요.' : '');
    }
  }

  function rememberSearch(value: string) {
    const term = value.trim();
    // Persist only supported menu keywords, not arbitrary input that could contain personal data.
    if (!knownSearchTerms.has(term.toLocaleLowerCase('ko-KR'))) return;
    updateRecent([term, ...recent.filter(item => item.toLocaleLowerCase('ko-KR') !== term.toLocaleLowerCase('ko-KR'))].slice(0, 8));
  }

  function chooseTerm(term: string) {
    setQuery(term);
    rememberSearch(term);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (results.length) rememberSearch(query);
    inputRef.current?.blur();
  }

  return (
    <section className="menu-search-page" aria-labelledby="search-title">
      <h1 className="visually-hidden" id="search-title">메뉴 검색</h1>
      <div className="menu-search-toolbar">
        <Link className="header-icon menu-search-back" to="/menu" aria-label="뒤로가기"><ChevronLeft aria-hidden="true" size={24} /></Link>
        <form className="search-form" onSubmit={handleSubmit} role="search">
          <label className="visually-hidden" htmlFor="menu-query">메뉴 검색어</label>
          <Search aria-hidden="true" size={20} />
          <input ref={inputRef} id="menu-query" onChange={(event) => setQuery(event.target.value)} placeholder="메뉴, 상품 등을 검색해 보세요" value={query} enterKeyHint="search" />
          {query && <button aria-label="검색어 지우기" onClick={() => { setQuery(''); inputRef.current?.focus(); }} type="button"><X aria-hidden="true" size={18} /></button>}
        </form>
      </div>
      <p role="status" className="visually-hidden">{historyNotice}</p>
      {!normalized ? (
        <div className="menu-search-content">
          <section className="search-suggestions" aria-labelledby="recent-search-title">
            <div className="search-section-heading">
              <h2 id="recent-search-title">최근 검색어</h2>
              {recent.length > 0 && <button className="search-clear-history" type="button" onClick={() => updateRecent([], '최근 검색어를 모두 삭제했어요.')}>전체삭제</button>}
            </div>
            {historyNotice.includes("삭제하지 못했어요") && <p className="search-empty-history">{historyNotice}</p>}
            {recent.length ? <div className="search-chips">
              {recent.map(term => <span className="search-recent-chip" key={term}>
                <button type="button" onClick={() => chooseTerm(term)}>{term}</button>
                <button type="button" aria-label={term + ' 검색 기록 삭제'} onClick={() => updateRecent(recent.filter(item => item !== term), term + ' 검색 기록을 삭제했어요.')}><X aria-hidden="true" size={16} /></button>
              </span>)}
            </div> : <p className="search-empty-history">최근 검색어가 없어요.</p>}
          </section>
          <section className="search-suggestions" aria-labelledby="recommended-search-title">
            <h2 id="recommended-search-title">추천 검색어</h2>
            <div className="search-chips">
              {recommendedTerms.map(term => <button key={term} onClick={() => chooseTerm(term)} type="button">{term}</button>)}
            </div>
          </section>
        </div>
      ) : (
        <div className="search-results" aria-live="polite">
          <p className="result-count">검색 결과 <strong>{results.length}</strong>건</p>
          {results.map((item) => (
            <Link className="search-result" key={item.title} to={paydayPath} onClick={() => {
              rememberSearch(query);
              const key = publicDemo ? DEMO_STORAGE_PREFIX + 'menu-history' : menuHistoryKey(userId);
              const current = readMenuHistory(key);
              saveMenuHistory(key, { ...current, recentServices: [paydayService] });
            }}>
              <span className="search-result-icon" aria-hidden="true"><Wallet size={19} /></span>
              <span><strong>{item.title}</strong><small>{item.path}</small></span>
              <ChevronRight aria-hidden="true" size={17} />
            </Link>
          ))}
          {results.length === 0 && <p className="empty-search">검색 결과가 없어요.<br />다른 검색어를 입력해 주세요.</p>}
        </div>
      )}
    </section>
  );
}
