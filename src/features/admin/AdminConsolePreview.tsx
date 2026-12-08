import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Activity, ArrowRight, Bell, Check, ChevronDown, CircleHelp, Clock3, Database, LayoutDashboard, Radio, RefreshCw, Search, ShieldCheck, Users, Wallet, X } from 'lucide-react';
import { type Activity as Log, type Audience, type Entry, GROUPS, PRESENCE, SALARY, formatKrw, initialEntries, isReady, isStudent, matchesAudience, payPreview, resetPreview } from './adminPreviewModel';
import './admin-console.css';

type Action = { type: 'pay' | 'reset'; ids: string[] } | { type: 'notice' };
const audienceNames: Record<Audience, string> = { all: '전체', real: 'DB 사용자', student: '학생 Mock' };

export default function AdminConsolePreview() {
  const [entries, setEntries] = useState(initialEntries);
  const [selected, setSelected] = useState<string[]>([]);
  const [audience, setAudience] = useState<Audience>('real');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [noticeAudience, setNoticeAudience] = useState<Audience>('all');
  const [noticeTitle, setNoticeTitle] = useState('우리WON 페이데이 체험을 시작합니다');
  const [noticeText, setNoticeText] = useState('지금부터 월급을 나누는 경험을 함께 시작해 주세요.');
  const [confirmText, setConfirmText] = useState('');
  const [logs, setLogs] = useState<Log[]>([]);
  const [message, setMessage] = useState('');
  const [updated, setUpdated] = useState('시안 초기 상태');
  const online = entries.filter(e => e.presence === 'online');
  const ready = entries.filter(isReady);
  const student = entries.filter(isStudent);
  const selectedRows = entries.filter(e => selected.includes(e.id));
  const visible = useMemo(() => entries.filter(e => matchesAudience(e, audience)
    && (filter === 'all' || filter === 'online' && e.presence === 'online' || filter === 'ready' && isReady(e) || filter === 'paid' && e.salary === 'paid' || filter === 'consent' && e.consent)
    && [e.name, e.id, e.persona, GROUPS[e.group]].join(' ').toLowerCase().includes(query.trim().toLowerCase())),
  [entries, audience, filter, query]);
  const targets = action?.type === 'pay' ? entries.filter(e => action.ids.includes(e.id) && isReady(e))
    : action?.type === 'reset' ? entries.filter(e => action.ids.includes(e.id) && e.resetAllowed)
    : action?.type === 'notice' ? online.filter(e => matchesAudience(e, noticeAudience)) : [];
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const open = (next: Action) => {
    setConfirmText('');
    setAction(next);
  };
  const stamp = () => new Date().toLocaleTimeString('ko-KR', { hour12: false });
  const log = (name: string, detail: string, count: number) => {
    const time = stamp();
    setLogs(old => [{ id: (old[0]?.id ?? 0) + 1, time, action: name, detail, count }, ...old]);
    setUpdated(time + ' · 시안 갱신');
    setMessage(name + ' 시안 처리 완료 · ' + count + '개 대상');
  };
  const submit = () => {
    if (!action || !targets.length) return;
    const ids = targets.map(e => e.id);
    if (action.type === 'pay') {
      setEntries(old => payPreview(old, ids));
      log('월급 지급', '가상 금융 상태 변경 · 수신 동의 ' + targets.filter(e => e.consent).length + '개 · 실제 전달 없음', ids.length);
    } else if (action.type === 'notice') {
      if (!noticeTitle.trim() || !noticeText.trim()) return;
      log('전체 공지', noticeTitle.trim() + ' · ' + audienceNames[noticeAudience] + ' · 실제 전달 없음', ids.length);
    } else {
      if (confirmText !== '초기화') return;
      setEntries(old => resetPreview(old, ids));
      log('시연 상태 초기화', '선택한 가상 계정/Mock만 최초 설정 전 상태로 변경', ids.length);
    }
    setSelected([]);
    setAction(null);
  };
  const toggle = (id: string) => setSelected(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  const selectVisible = () => {
    if (visible.every(e => selected.includes(e.id))) setSelected(old => old.filter(id => !visible.some(e => e.id === id)));
    else setSelected(old => [...new Set([...old, ...visible.map(e => e.id)])]);
  };
  const switchAudience = (next: Audience) => { setAudience(next); setSelected([]); setQuery(''); setFilter('all'); };
  const openPay = (rows: Entry[]) => open({ type: 'pay', ids: rows.filter(isReady).map(e => e.id) });
  const openReset = (rows: Entry[]) => open({ type: 'reset', ids: rows.filter(e => e.resetAllowed).map(e => e.id) });

  return <div className="ac-console">
    <aside className="ac-side" aria-label="관리자 메뉴">
      <div className="ac-brand"><span className="ac-logo">W</span><div><b>우리WON</b><strong>PAYDAY</strong><small>OPERATIONS CONSOLE</small></div></div>
      <div className="ac-side-section">WORKSPACE</div>
      <button className="ac-nav active" onClick={() => scrollTo('ac-top')}><LayoutDashboard size={19} /> 운영 현황</button>
      <button className="ac-nav" onClick={() => scrollTo('ac-users')}><Users size={19} /> 사용자 관리</button>
      <button className="ac-nav" onClick={() => openPay(ready)} disabled={!ready.length}><Wallet size={19} /> 월급 지급</button>
      <button className="ac-nav" onClick={() => open({ type: 'notice' })}><Radio size={19} /> 전체 방송</button>
      <div className="ac-side-section">SYSTEM</div>
      <button className="ac-nav" onClick={() => scrollTo('ac-history')}><Activity size={19} /> 운영 내역</button>
      <button className="ac-nav" onClick={() => scrollTo('ac-reset')}><Database size={19} /> 시연 초기화</button>
      <div className="ac-side-foot"><ShieldCheck size={21} /><div><b>운영자 전용 시안</b><small>실제 데이터 미연동</small></div></div>
    </aside>
    <main className="ac-main" id="ac-top">
      <header className="ac-header"><div><span className="ac-eyebrow">PRESENTATION / CONTROL CENTER</span><h1>발표 운영 센터</h1><p>모든 시연 흐름을 한 곳에서 관리하세요.</p></div>
        <div className="ac-header-right"><span className="ac-preview"><span /> 개발용 미리보기</span><button className="ac-icon-button" aria-label="시안 갱신" onClick={() => { setUpdated(stamp() + ' · 시안 갱신'); setMessage('예시 데이터를 다시 표시했어요.'); }}><RefreshCw size={18} /></button><span className="ac-avatar">운영</span></div>
      </header>
      <section className="ac-hero" aria-label="발표 제어">
        <div><div className="ac-hero-eyebrow"><Radio size={16}/> PRESENTATION MODE</div><h2>지금, 함께 월급을 받아볼까요?</h2><p>실제 시연 계정의 모의 급여 지급과 학생 체험 신호를 구분해 관리합니다.</p></div>
        <button className="ac-hero-btn" disabled={!ready.length} onClick={() => openPay(ready)}>전체 월급 지급 <ArrowRight size={18}/></button>
      </section>
      <div className="ac-overview" aria-label="예시 운영 현황">
        <Stat icon={<Users size={20}/>} tone="blue" label="DB 등록 사용자" value={entries.length - student.length} note="가상 DB 계정" />
        <Stat icon={<Radio size={20}/>} tone="green" label="현재 접속" value={online.length} note="예시 활성 세션 추정" />
        <Stat icon={<Wallet size={20}/>} tone="violet" label="지급 가능" value={ready.length} note="실제 모드 + Mock" />
        <Stat icon={<Bell size={20}/>} tone="amber" label="알림 동의" value={entries.filter(e => e.consent).length} note="수신 선택 ON" />
      </div>
      <div className="ac-workspace">
        <section id="ac-users" className="ac-panel ac-users" aria-labelledby="ac-users-title">
          <div className="ac-panel-head"><div><h2 id="ac-users-title">사용자 현황</h2><p>등록 고객 및 익명 학생 체험을 분리해 관리합니다.</p></div><span className="ac-time"><Clock3 size={14}/>{updated}</span></div>
          <div className="ac-tabs" role="group" aria-label="사용자 유형">
            {(['real', 'student', 'all'] as const).map(mode => <button key={mode} className={audience === mode ? 'active' : ''} aria-pressed={audience === mode} onClick={() => switchAudience(mode)}>{audienceNames[mode]} <span>{entries.filter(e => matchesAudience(e, mode)).length}</span></button>)}
          </div>
          <div className="ac-tools"><label className="ac-search"><Search size={17}/><input aria-label="사용자 검색" placeholder="이름, 계정, 시나리오 검색" value={query} onChange={e => setQuery(e.target.value)}/></label><label className="ac-filter"><select aria-label="상태 필터" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">모든 상태</option><option value="online">접속 중</option><option value="ready">지급 가능</option><option value="paid">지급 완료</option><option value="consent">알림 동의</option></select><ChevronDown size={15}/></label></div>
          <div className="ac-table-scroll"><table><thead><tr><th><input type="checkbox" aria-label="현재 목록 전체 선택" checked={visible.length > 0 && visible.every(e => selected.includes(e.id))} disabled={!visible.length} onChange={selectVisible}/></th><th>사용자 / 시나리오</th><th>접속</th><th>알림</th><th>급여 상태</th><th>작업</th></tr></thead><tbody>
            {visible.map(e => <tr key={e.id}><td><input type="checkbox" aria-label={e.name + ' 선택'} checked={selected.includes(e.id)} onChange={() => toggle(e.id)}/></td><td><div className="ac-person"><span className={'ac-person-icon ' + (isStudent(e) ? 'student' : '')}>{isStudent(e) ? 'S' : e.name.substring(0, 1)}</span><div><strong>{e.name}</strong><small>{GROUPS[e.group]} · {e.persona}</small></div></div></td><td><span className={'ac-presence ' + e.presence}><i/>{PRESENCE[e.presence]}</span></td><td><span className={'ac-consent ' + (e.consent ? 'on' : '')}>{e.consent ? <><Check size={13}/> ON</> : 'OFF'}</span>{e.devicePush && <small className="ac-device">기기 허용</small>}</td><td><span className={'ac-status ' + e.salary}>{SALARY[e.salary]}</span>{e.amount > 0 && <small className="ac-money">{formatKrw(e.amount)}</small>}</td><td><button className="ac-mini" disabled={!isReady(e)} onClick={() => openPay([e])}>지급</button></td></tr>)}
          </tbody></table>{!visible.length && <div className="ac-empty">조건에 맞는 예시 사용자가 없어요.</div>}</div>
          <div className="ac-table-footer"><span>{visible.length}개 표시 · <b>{selected.length}개 선택</b></span><div><button className="ac-secondary" disabled={!selectedRows.some(e => e.resetAllowed)} onClick={() => openReset(selectedRows)}>선택 초기화</button><button className="ac-primary" disabled={!selectedRows.some(isReady)} onClick={() => openPay(selectedRows)}>선택 월급 지급</button></div></div>
        </section>
        <aside className="ac-actions">
          <section className="ac-panel ac-action-card"><div className="ac-action-icon blue"><Radio size={21}/></div><h2>전체 방송</h2><p>발표 중 접속한 심사위원과 학생에게 공지 또는 월급 체험 신호를 전달합니다.</p><div className="ac-action-meta"><span>학생 Mock 접속</span><strong>{student.filter(e => e.presence === 'online').length}개 세션</strong></div><button className="ac-primary full" onClick={() => open({ type: 'notice' })}><Bell size={16}/> 공지 보내기</button><button className="ac-secondary full" disabled={!ready.some(isStudent)} onClick={() => openPay(ready.filter(isStudent))}>학생 월급 체험 시작</button></section>
          <section id="ac-reset" className="ac-panel ac-action-card"><div className="ac-action-icon danger"><Database size={21}/></div><h2>시연 초기화</h2><p>승인된 가상 계정 또는 학생 Mock을 처음 설정하기 전 상태로 되돌립니다.</p><div className="ac-safe"><ShieldCheck size={16}/> 전체 DB 삭제 기능 없음</div><button className="ac-danger full" disabled={!selectedRows.some(e => e.resetAllowed)} onClick={() => openReset(selectedRows)}>선택 계정 초기화</button><button className="ac-secondary full" onClick={() => openReset(student)}>학생 Mock 전체 초기화</button><small>실제 서버 초기화는 백업·권한·진행 중 거래 확인 후 연동합니다.</small></section>
          <section className="ac-help"><CircleHelp size={18}/><div><strong>시안 사용 안내</strong><p>현재 화면의 모든 숫자와 처리 결과는 예시입니다. 실제 DB와 연결하지 않습니다.</p></div></section>
        </aside>
      </div>
      <section id="ac-history" className="ac-panel ac-history"><div className="ac-panel-head"><div><h2>운영 내역</h2><p>현재 브라우저에서 실행한 시안 동작만 표시합니다.</p></div><span className="ac-time"><Activity size={15}/> {logs.length}건</span></div>{logs.length ? logs.map(item => <div className="ac-log" key={item.id}><span className="ac-log-time">{item.time}</span><div><b>{item.action}</b><p>{item.detail}</p></div><span className="ac-status paid">{item.count}개 · 시안</span></div>) : <div className="ac-empty">아직 수행한 시안 작업이 없어요.</div>}</section>
      <footer className="ac-footer"><ShieldCheck size={15}/> PAYDAY OPERATIONS · 개발용 가상 화면 · 새로고침하면 예시 상태가 복원됩니다.</footer>
    </main>
    {message && <div className="ac-toast" role="status"><Check size={18}/><span>{message}</span><button aria-label="안내 닫기" onClick={() => setMessage('')}><X size={18}/></button></div>}
    {action && <ActionDialog key={action.type} action={action} targets={targets} confirmText={confirmText} setConfirmText={setConfirmText} noticeAudience={noticeAudience} setNoticeAudience={setNoticeAudience} noticeTitle={noticeTitle} setNoticeTitle={setNoticeTitle} noticeText={noticeText} setNoticeText={setNoticeText} close={() => setAction(null)} submit={submit}/>}
  </div>;
}

function Stat({ icon, tone, label, value, note }: { icon: ReactNode; tone: string; label: string; value: number; note: string }) {
  return <div className="ac-stat"><span className={'ac-stat-icon ' + tone}>{icon}</span><div><span>{label}</span><strong>{value}<small>개</small></strong><p>{note}</p></div></div>;
}

function ActionDialog({ action, targets, confirmText, setConfirmText, noticeAudience, setNoticeAudience, noticeTitle, setNoticeTitle, noticeText, setNoticeText, close, submit }: {
  action: Action; targets: Entry[]; confirmText: string; setConfirmText: (value: string) => void;
  noticeAudience: Audience; setNoticeAudience: (value: Audience) => void; noticeTitle: string; setNoticeTitle: (value: string) => void; noticeText: string; setNoticeText: (value: string) => void;
  close: () => void; submit: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  const title = action.type === 'pay' ? '월급 지급 확인' : action.type === 'notice' ? '전체 공지 보내기' : '시연 상태 초기화';
  const blocked = !targets.length || action.type === 'reset' && confirmText !== '초기화' || action.type === 'notice' && (!noticeTitle.trim() || !noticeText.trim());
  return <dialog ref={dialog} className="ac-modal" aria-labelledby="ac-modal-title" onCancel={e => { e.preventDefault(); close(); }}>
      <div className="ac-modal-head"><div><span className="ac-eyebrow">SIMULATION ONLY</span><h2 id="ac-modal-title">{title}</h2></div><button className="ac-icon-button" aria-label="닫기" onClick={close}><X size={20}/></button></div>
      <p className="ac-modal-note">개발용 시안입니다. 실제 지급, 방송, 데이터 삭제는 수행하지 않습니다.</p>
      {action.type === 'notice' ? <div className="ac-notice-fields"><label>대상<select value={noticeAudience} onChange={e => setNoticeAudience(e.target.value as Audience)}>{(['all', 'real', 'student'] as const).map(v => <option key={v} value={v}>{audienceNames[v]}</option>)}</select></label><label>제목<input maxLength={60} value={noticeTitle} onChange={e => setNoticeTitle(e.target.value)}/></label><label>내용<textarea maxLength={240} rows={3} value={noticeText} onChange={e => setNoticeText(e.target.value)}/></label><div className="ac-notice-preview"><Bell size={18}/><div><b>{noticeTitle || '공지 제목'}</b><p>{noticeText || '공지 내용'}</p></div></div></div> : <><div className="ac-target-summary"><span>DB 사용자 <b>{targets.filter(e => !isStudent(e)).length}개</b></span><span>학생 Mock <b>{targets.filter(isStudent).length}개</b></span></div><div className="ac-target-list">{targets.map(e => <div key={e.id}><span>{e.name}</span><b>{action.type === 'pay' ? formatKrw(e.amount) : '최초 설정 전'}</b></div>)}</div></>}
      {action.type === 'pay' && <div className="ac-safe"><Bell size={17}/> 수신 동의 {targets.filter(e => e.consent).length}개 · 미동의자는 입금만</div>}
      {action.type === 'reset' && <label className="ac-confirm">승인된 시연 계정만 초기화하는 시안입니다. 확인을 위해 ‘초기화’를 입력하세요.<input placeholder="초기화" value={confirmText} onChange={e => setConfirmText(e.target.value)}/></label>}
      <div className="ac-modal-footer"><button className="ac-secondary" onClick={close}>취소</button><button className={action.type === 'reset' ? 'ac-danger' : 'ac-primary'} disabled={blocked} onClick={submit}>{targets.length}개 {action.type === 'pay' ? '시안 지급' : action.type === 'notice' ? '시안 전송' : '시안 초기화'}</button></div>
    </dialog>;
}
