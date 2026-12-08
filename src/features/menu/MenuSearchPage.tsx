import './home-menu-layout.css';
import './menu-ux.css';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Search, Wallet, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from '../../app/SessionContext';
import { DEMO_STORAGE_PREFIX } from '../../app/demoSession';
import { paydayService, paydayPath, menuHistoryKey, readMenuHistory, saveMenuHistory } from './menuHistory';

const searchTerms = [
  { title: paydayService, path: `편의 서비스 › ${paydayService}`, aliases: ['페이데이', paydayService, 'payday', '월급', '월급 관리', '월급 배분', '급여 분석', '금융 캘린더', '배분 이력'] },
];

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
  const composingRef = useRef(false);
  const recentHeadingRef = useRef<HTMLHeadingElement>(null);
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
    if (composingRef.current) return;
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
          <input ref={inputRef} id="menu-query" onChange={(event) => setQuery(event.target.value)} placeholder="메뉴, 상품 등을 검색해 보세요" value={query} enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} onCompositionStart={() => { composingRef.current = true; }} onCompositionEnd={() => { composingRef.current = false; }} onKeyDown={event => { if (event.key === 'Enter' && (composingRef.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault(); }} />
          {query && <button aria-label="검색어 지우기" onClick={() => { setQuery(''); inputRef.current?.focus(); }} type="button"><X aria-hidden="true" size={18} /></button>}
        </form>
      </div>
      <p role="status" className="visually-hidden">{historyNotice}</p>
      <p role="status" aria-atomic="true" className="visually-hidden" aria-label="검색 결과 안내">{normalized ? `검색 결과 ${results.length}건` : ''}</p>
      {!normalized ? (
        <div className="menu-search-content">
          <section className="search-suggestions" aria-labelledby="recent-search-title">
            <div className="search-section-heading">
              <h2 id="recent-search-title" ref={recentHeadingRef} tabIndex={-1}>최근 검색어</h2>
              {recent.length > 0 && <button className="search-clear-history" type="button" onClick={() => { updateRecent([], '최근 검색어를 모두 삭제했어요.'); recentHeadingRef.current?.focus({ preventScroll: true }); }}>전체삭제</button>}
            </div>
            {historyNotice.includes("삭제하지 못했어요") && <p className="search-empty-history">{historyNotice}</p>}
            {recent.length ? <div className="search-chips">
              {recent.map(term => <span className="search-recent-chip" key={term}>
                <button type="button" onClick={() => chooseTerm(term)}>{term}</button>
                <button type="button" aria-label={term + ' 검색 기록 삭제'} onClick={() => { updateRecent(recent.filter(item => item !== term), term + ' 검색 기록을 삭제했어요.'); recentHeadingRef.current?.focus({ preventScroll: true }); }}><X aria-hidden="true" size={16} /></button>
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
        <div className="search-results">
          <p className="result-count" aria-hidden="true">검색 결과 <strong>{results.length}</strong>건</p>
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
          {results.length === 0 && <div className="empty-search">검색 결과가 없어요.<br />다른 검색어를 입력해 주세요.<button className="menu-search-retry" type="button" onClick={() => { setQuery(''); inputRef.current?.focus(); }}>검색어 다시 입력</button></div>}
        </div>
      )}
    </section>
  );
}
