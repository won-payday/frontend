import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Activity, ArrowRight, Bell, Check, ChevronDown, CircleHelp, Clock3, Database, LayoutDashboard, Radio, Search, ShieldCheck, Users, Wallet, X } from 'lucide-react';
import { type Activity as Log, type Audience, type Entry, GROUPS, PRESENCE, SALARY, formatKrw, initialEntries, isPayrollReady, isStudentReady, isStudent, matchesAudience, payPreview, resetPreview } from './adminPreviewModel';
import { AdminInfoTip } from './AdminInfoTip';
import './admin-console.css';

type Action = { type: 'pay' | 'experience' | 'reset'; ids: string[] } | { type: 'notice' };
const audienceNames: Record<Audience, string> = { all: '전체', real: '승인 시연 계정', student: '학생 체험' };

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
  const approved = entries.filter(e => !isStudent(e) && e.group !== 'member');
  const payrollReady = approved.filter(isPayrollReady);
  const paidCount = approved.filter(e => e.salary === 'paid').length;
  const waitingCount = approved.length - payrollReady.length - paidCount;
  const student = entries.filter(isStudent);
  const studentReady = student.filter(isStudentReady);
  const selectedRows = entries.filter(e => selected.includes(e.id));
  const selectedPayroll = selectedRows.filter(isPayrollReady);
  // 실제 관리자 조회 계약과 같이 일반 미승인 가입자는 전체 집계에만 표시한다.
  const visible = useMemo(() => entries.filter(e => e.group !== 'member' && matchesAudience(e, audience)
    && (filter === 'all' || filter === 'online' && e.presence === 'online' || filter === 'ready' && (isPayrollReady(e) || isStudentReady(e)) || filter === 'paid' && e.salary === 'paid' || filter === 'consent' && e.consent)
    && [e.name, e.id, e.persona, GROUPS[e.group]].join(' ').toLowerCase().includes(query.trim().toLowerCase())),
  [entries, audience, filter, query]);
  const targets = action?.type === 'pay' ? entries.filter(e => action.ids.includes(e.id) && isPayrollReady(e))
    : action?.type === 'experience' ? entries.filter(e => action.ids.includes(e.id) && isStudentReady(e))
    : action?.type === 'reset' ? entries.filter(e => action.ids.includes(e.id) && e.resetAllowed)
    : action?.type === 'notice' ? online.filter(e => e.group !== 'member' && matchesAudience(e, noticeAudience)) : [];
  const [activeSection, setActiveSection] = useState('ac-top');
  const scrollTo = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  const open = (next: Action) => {
    setConfirmText('');
    setAction(next);
  };
  const stamp = () => new Date().toLocaleTimeString('ko-KR', { hour12: false });
  const log = (name: string, detail: string, count: number) => {
    const time = stamp();
    setLogs(old => [{ id: (old[0]?.id ?? 0) + 1, time, action: name, detail, count }, ...old]);
    setUpdated(time);
    setMessage(name + ' 시안 처리 완료 · ' + count + '개 대상');
  };
  const submit = () => {
    if (!action || !targets.length) return;
    const ids = targets.map(e => e.id);
    if (action.type === 'pay') {
      setEntries(old => payPreview(old, ids));
      log('월급 지급', '예시 급여 지급 · 수신 동의 ' + targets.filter(e => e.consent).length + '개 · 실제 전달 없음', ids.length);
    } else if (action.type === 'experience') {
      setEntries(old => payPreview(old, ids));
      log('학생 체험 시작', '준비된 학생의 로컬 예시 상태 변경 · 실제 금융 거래·전달 없음', ids.length);
    } else if (action.type === 'notice') {
      if (!noticeTitle.trim() || !noticeText.trim()) return;
      log('공지 전송', noticeTitle.trim() + ' · ' + audienceNames[noticeAudience] + ' · 실제 전달 없음', ids.length);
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
  const openPay = (rows: Entry[]) => open({ type: 'pay', ids: rows.filter(isPayrollReady).map(e => e.id) });
  const openExperience = () => open({ type: 'experience', ids: studentReady.map(e => e.id) });
  const openReset = (rows: Entry[]) => open({ type: 'reset', ids: rows.filter(e => e.resetAllowed).map(e => e.id) });

  return <div className="ac-console">
    <aside className="ac-side" aria-label="관리자 메뉴">
      <div className="ac-brand"><span className="ac-logo">W</span><div><b>우리WON</b><strong>페이데이</strong></div></div>
      <div className="ac-workspace-label"><span className="ac-workspace-dot"/><div><strong>시연 운영</strong><small>관리자 워크스페이스</small></div></div>
      <div className="ac-side-section">운영 관리</div>
      <button className={'ac-nav ' + (activeSection === 'ac-top' ? 'active' : '')} onClick={() => scrollTo('ac-top')}><LayoutDashboard size={18}/> 운영 현황</button>
      <button className={'ac-nav ' + (activeSection === 'ac-users' ? 'active' : '')} onClick={() => scrollTo('ac-users')}><Users size={18}/> 사용자 관리</button>
      <button className="ac-nav" onClick={() => openPay(payrollReady)} disabled={!payrollReady.length}><Wallet size={18}/> 월급 지급</button>
      <button className="ac-nav" onClick={() => open({ type: 'notice' })}><Radio size={18}/> 실시간 공지</button>
      <div className="ac-side-section">시스템</div>
      <button className={'ac-nav ' + (activeSection === 'ac-history' ? 'active' : '')} onClick={() => scrollTo('ac-history')}><Activity size={18}/> 운영 내역</button>
      <button className={'ac-nav ' + (activeSection === 'ac-reset' ? 'active' : '')} onClick={() => scrollTo('ac-reset')}><Database size={18}/> 시연 초기화</button>
      <div className="ac-side-foot"><ShieldCheck size={19}/><div><b>개발용 미리보기</b><small>실제 데이터 미연동</small></div></div>
    </aside>
    <main className="ac-main" id="ac-top">
      <header className="ac-header">
        <div className="ac-breadcrumb"><span>워크스페이스</span><span aria-hidden="true">/</span><strong>시연 운영</strong></div>
        <div className="ac-header-right"><span className="ac-preview"><span/> 개발용 시안 · 예시 데이터</span><AdminInfoTip label="데이터 갱신" description="개발용 시안은 서버와 연결되지 않아 새 데이터를 조회하지 않습니다. 현재 화면에서 한 작업은 즉시 반영됩니다. 실제 관리자 연동 시 5초 간격 자동 조회와 작업 직후 재조회, 수동 새로고침을 제공할 계획입니다. 연결 오류나 갱신 중단 시 마지막 성공 시각과 미확인 상태를 구분합니다."/><span className="ac-avatar" aria-label="운영자">운영</span></div>
      </header>
      <div className="ac-page-heading">
        <div><h1>시연 운영 콘솔</h1><p>접속 현황, 모의 급여 지급, 학생 체험을 한곳에서 관리합니다.</p></div>
        <div className="ac-heading-meta"><Clock3 size={14}/><span>마지막 시안 작업 · {updated}</span></div>
      </div>
      <div className="ac-overview" aria-label="예시 운영 현황">
        <Stat icon={<Users size={19}/>} label="DB 등록 사용자" tip="DB에 등록된 전체 예시 고객 수입니다. 승인되지 않은 일반 가입자도 집계에는 포함하지만 상세 목록에는 표시하지 않습니다. 학생 익명 체험은 DB 가입자가 아니므로 별도 집계합니다." value={entries.length - student.length} note={'학생 체험 ' + student.length + '개 별도'} />
        <Stat icon={<Radio size={19}/>} label="현재 접속" tip="등록 고객과 익명 학생의 접속 상태를 합산한 예시 수치입니다. 실제 연동 시 최근 heartbeat(주기적 접속 신호)를 기준으로 추정하며, 관측이 꺼져 있거나 확인되지 않으면 0명으로 단정하지 않습니다. 사람 수와 기기·세션 수는 다를 수 있습니다." value={online.length} note={'DB ' + online.filter(e => !isStudent(e)).length + ' · 학생 ' + online.filter(isStudent).length} />
        <Stat icon={<Wallet size={19}/>} label="월급 지급 가능" tip="필수 설정을 완료하고 아직 모의 월급을 지급하지 않은 승인 예시 계정입니다. 실제 지급 가능 여부는 서버 미리보기의 검산 결과로 확정합니다. 학생은 금융 거래 없이 별도 체험 신호를 받으므로 이 지급 대상에는 포함되지 않습니다." value={payrollReady.length} note={'학생 체험 가능 ' + studentReady.length + '개 별도'} />
        <Stat icon={<Bell size={19}/>} label="알림 동의" tip="현재 시안의 수신 설정 ON 수입니다. 실제 급여 입금과 알림 동의는 별개로, 동의하지 않아도 승인된 모의 입금은 가능합니다. 앱 내부 알림과 OS 푸시는 별도 서버 설정과 권한을 따르며 이 숫자는 실제 전송 성공 수가 아닙니다." value={entries.filter(e => e.consent).length} note="수신 설정 ON · 가상 상태" />
      </div>
      <section className="ac-hero" aria-label="시연 제어">
        <div className="ac-hero-copy"><span className="ac-hero-eyebrow"><Wallet size={16}/> 월급 체험</span><h2 className="ac-title-with-tip">시연 준비 현황 <AdminInfoTip label="시연 준비 현황" description="승인 시연 계정의 월급 지급 현황입니다. 가능은 지급 준비 완료, 완료는 예시 지급 완료, 대기는 그 외 상태입니다. 좌측 월급 지급과 전체 월급 지급은 같은 확인창을 열며 승인된 지급 가능 계정만 대상으로 합니다. 학생 체험 시작은 별도입니다."/></h2><p>승인 계정의 모의 월급 지급 상태를 확인합니다.</p></div>
        <div className="ac-progress">
          <div className="ac-progress-heading"><span>전체 승인 시연 계정</span><strong>{approved.length}개</strong></div>
          <div className="ac-progress-track" role="img" aria-label={'월급 지급 가능 ' + payrollReady.length + '개, 지급 완료 ' + paidCount + '개, 설정 대기 ' + waitingCount + '개'}>
            <span className="ac-progress-ready" style={{ flex: payrollReady.length }}/><span className="ac-progress-paid" style={{ flex: paidCount }}/><span className="ac-progress-waiting" style={{ flex: waitingCount }}/>
          </div>
          <div className="ac-progress-legend"><span><i className="ac-progress-ready"/> 가능 <b>{payrollReady.length}</b></span><span><i className="ac-progress-paid"/> 완료 <b>{paidCount}</b></span><span><i className="ac-progress-waiting"/> 대기 <b>{waitingCount}</b></span></div>
        </div>
        <button className="ac-primary ac-hero-btn" disabled={!payrollReady.length} onClick={() => openPay(payrollReady)}>전체 월급 지급 <ArrowRight size={17}/></button>
      </section>
      <div className="ac-workspace">
        <section id="ac-users" className="ac-panel ac-users" aria-labelledby="ac-users-title">
          <div className="ac-panel-head"><div><h2 id="ac-users-title" className="ac-title-with-tip">사용자 관리 <AdminInfoTip label="사용자 관리" description="심사위원·발표자·예비 등 승인된 예시 계정과 학생 익명 세션만 상세 표시합니다. P01~P05는 합성 금융 시나리오를 뜻합니다. 학생은 금융 계정이 아니며 금액을 표시하지 않습니다. 최근 접속은 관측 기준이 지난 상태로 실제 로그아웃을 뜻하지 않습니다."/></h2><p>승인 시연 계정과 익명 학생을 표시합니다. 일반 가입자는 집계만 제공합니다.</p></div><span className="ac-time"><Users size={15}/> {entries.filter(e => e.group !== 'member').length}개 상세 대상</span></div>
          <div className="ac-tabs" role="group" aria-label="사용자 유형">
            {(['real', 'student', 'all'] as const).map(mode => <button key={mode} className={audience === mode ? 'active' : ''} aria-pressed={audience === mode} onClick={() => switchAudience(mode)}>{audienceNames[mode]} <span>{entries.filter(e => e.group !== 'member' && matchesAudience(e, mode)).length}</span></button>)}
          </div>
          <div className="ac-tools"><label className="ac-search"><Search size={17}/><input aria-label="사용자 검색" placeholder="이름, 계정, 시나리오 검색" value={query} onChange={e => setQuery(e.target.value)}/></label><label className="ac-filter"><select aria-label="상태 필터" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">모든 상태</option><option value="online">접속 중</option><option value="ready">지급·체험 가능</option><option value="paid">지급·체험 완료</option><option value="consent">알림 동의</option></select><ChevronDown size={15}/></label></div>
          <div className="ac-table-scroll"><table><thead><tr><th><input type="checkbox" aria-label="현재 목록 전체 선택" checked={visible.length > 0 && visible.every(e => selected.includes(e.id))} disabled={!visible.length} onChange={selectVisible}/></th><th>사용자 / 시나리오</th><th>접속</th><th>알림 동의</th><th>급여·체험 상태</th><th>작업</th></tr></thead><tbody>
            {visible.map(e => <tr key={e.id} className={selected.includes(e.id) ? 'selected' : undefined}><td><input type="checkbox" aria-label={e.name + ' 선택'} checked={selected.includes(e.id)} onChange={() => toggle(e.id)}/></td><td><div className="ac-person"><span className={'ac-person-icon ' + (isStudent(e) ? 'student' : '')}>{isStudent(e) ? 'S' : e.name.substring(0, 1)}</span><div><strong>{e.name}</strong><small>{isStudent(e) ? '익명 체험 세션' : `${GROUPS[e.group]} · ${e.persona}`}</small></div></div></td><td><span className={'ac-presence ' + e.presence}><i/>{PRESENCE[e.presence]}</span></td><td><span className={'ac-consent ' + (e.consent ? 'on' : '')}>{e.consent ? <><Check size={13}/> ON</> : 'OFF'}</span>{!isStudent(e) && e.devicePush && <small className="ac-device">기기 허용</small>}</td><td><span className={'ac-status ' + e.salary}>{isStudent(e) ? ({ ready: '체험 가능', waiting: '설정 대기', paid: '체험 시작' } as const)[e.salary] : SALARY[e.salary]}</span>{!isStudent(e) && e.amount > 0 && <small className="ac-money">{formatKrw(e.amount)}</small>}</td><td>{isStudent(e) ? <span className="ac-row-note">전체 체험 대상</span> : <button className="ac-mini" disabled={!isPayrollReady(e)} onClick={() => openPay([e])}>월급 지급</button>}</td></tr>)}
          </tbody></table>{!visible.length && <div className="ac-empty">조건에 맞는 예시 사용자가 없어요.</div>}</div>
          <div className="ac-table-footer"><div className="ac-selection-summary"><span>{visible.length}개 표시 <span aria-hidden="true">·</span> <b>{selected.length}개 선택</b></span>{selected.length > 0 && <span className="ac-row-note">월급 지급 가능 {selectedPayroll.length}개</span>}{selected.length > 0 && <button className="ac-clear" onClick={() => setSelected([])}>선택 해제</button>}</div><div className="ac-selection-actions"><button className="ac-secondary" disabled={!selectedRows.some(e => e.resetAllowed)} onClick={() => openReset(selectedRows)}>선택 초기화</button><button className="ac-primary" disabled={!selectedPayroll.length} onClick={() => openPay(selectedPayroll)}>선택 월급 지급</button></div></div>
        </section>
        <aside className="ac-actions">
          <section className="ac-panel ac-action-card"><div className="ac-action-heading"><div className="ac-action-icon blue"><Radio size={19}/></div><h2 className="ac-title-with-tip">실시간 공지 <AdminInfoTip label="실시간 공지" description="학생에게 체험 안내 메시지를 전달하는 운영 기능입니다. 실제 서버 계약은 학생 개별·선택·전체 공지를 지원하며 수신 정책을 별도로 확인해야 합니다. 현재 화면은 예시 전송 기록만 만들고 실제 고객·학생에게 알림을 보내지 않습니다."/></h2></div><p>공지와 학생 체험 시작을 미리 확인합니다. 실제 연동 범위는 서버 승인 계약을 따릅니다.</p><div className="ac-action-meta"><span>학생 접속</span><strong>{student.filter(e => e.presence === 'online').length}개 세션</strong></div><button className="ac-secondary full" onClick={() => open({ type: 'notice' })}><Bell size={16}/> 공지 보내기</button><div className="ac-action-with-tip"><button className="ac-secondary full" disabled={!studentReady.length} onClick={openExperience}>학생 체험 시작</button><AdminInfoTip label="학생 체험 시작" description="학생 화면에서 월급 체험을 함께 시작하기 위한 신호입니다. 실제 서버는 학생 전체 대상으로 신호를 전달하며 학생 DB 계정 생성, 금융 원장 변경, 실제 AI 호출을 하지 않습니다. 이 시안은 준비된 학생의 가상 상태만 변경합니다."/></div></section>
          <section id="ac-reset" className="ac-panel ac-action-card"><div className="ac-action-heading"><div className="ac-action-icon danger"><Database size={19}/></div><h2 className="ac-title-with-tip">시연 초기화 <AdminInfoTip label="시연 초기화" description="이 시안은 선택한 승인 예시 계정 또는 학생의 화면 상태만 최초 설정 전으로 되돌립니다. 실제 계정 초기화는 별도 승인·백업·거래 검증이 필요하며 현재 연결되지 않았습니다. 학생 전체 초기화는 로컬 체험 상태를 위한 신호이고 전체 DB 삭제가 아닙니다."/></h2></div><p>승인된 가상 계정 또는 학생 체험을 처음 설정하기 전 상태로 되돌립니다.</p><div className="ac-safe"><ShieldCheck size={16}/> 전체 DB 삭제 기능 없음</div><button className="ac-danger full" disabled={!selectedRows.some(e => e.resetAllowed)} onClick={() => openReset(selectedRows)}>선택 계정 초기화</button><button className="ac-secondary full" onClick={() => openReset(student)}>학생 체험 전체 초기화</button><small>실제 서버 초기화는 백업·권한·진행 중 거래 확인 후 연동합니다.</small></section>
          <section className="ac-help"><CircleHelp size={18}/><div><strong>시안 사용 안내</strong><p>현재 화면의 모든 숫자와 처리 결과는 예시입니다. 실제 DB와 연결하지 않습니다.</p></div></section>
        </aside>
      </div>
      <section id="ac-history" className="ac-panel ac-history"><div className="ac-panel-head"><div><h2 className="ac-title-with-tip">운영 내역 <AdminInfoTip label="운영 내역" description="현재 브라우저에서 수행한 예시 작업과 대상 수를 보여줍니다. 실제 서버 감사 기록이나 알림 수신 확인은 아닙니다. 새로고침하면 예시 상태와 작업 기록이 복원 또는 초기화됩니다."/></h2><p>현재 브라우저에서 실행한 시안 동작만 표시합니다.</p></div><span className="ac-time"><Activity size={15}/> {logs.length}건</span></div>{logs.length ? logs.map(item => <div className="ac-log" key={item.id}><span className="ac-log-time">{item.time}</span><div><b>{item.action}</b><p>{item.detail}</p></div><span className="ac-status paid">{item.count}개 · 시안</span></div>) : <div className="ac-empty ac-history-empty"><span className="ac-empty-icon"><Activity size={21}/></span><strong>아직 운영 내역이 없어요</strong><p>가상 지급, 공지 또는 초기화 작업을 실행하면 이곳에 기록됩니다.</p></div>}</section>
      <footer className="ac-footer"><ShieldCheck size={15}/> PAYDAY OPERATIONS · 개발용 가상 화면 · 새로고침하면 예시 상태가 복원됩니다.</footer>
    </main>
    {message && <div className="ac-toast" role="status"><Check size={18}/><span>{message}</span><button aria-label="안내 닫기" onClick={() => setMessage('')}><X size={18}/></button></div>}
    {action && <ActionDialog key={action.type} action={action} targets={targets} confirmText={confirmText} setConfirmText={setConfirmText} noticeAudience={noticeAudience} setNoticeAudience={setNoticeAudience} noticeTitle={noticeTitle} setNoticeTitle={setNoticeTitle} noticeText={noticeText} setNoticeText={setNoticeText} close={() => setAction(null)} submit={submit}/>}
  </div>;
}

function Stat({ icon, label, tip, value, note }: { icon: ReactNode; label: string; tip: string; value: number; note: string }) {
  return <div className="ac-stat"><div className="ac-stat-heading"><span className="ac-title-with-tip">{label}<AdminInfoTip label={label} description={tip}/></span><span className="ac-stat-icon">{icon}</span></div><strong>{value}<small>개</small></strong><p>{note}</p></div>;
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
  const title = action.type === 'pay' ? '월급 지급 확인' : action.type === 'experience' ? '학생 체험 시작 확인' : action.type === 'notice' ? '공지 보내기' : '시연 상태 초기화';
  const blocked = !targets.length || action.type === 'reset' && confirmText !== '초기화' || action.type === 'notice' && (!noticeTitle.trim() || !noticeText.trim());
  return <dialog ref={dialog} className="ac-modal" aria-labelledby="ac-modal-title" onCancel={e => { e.preventDefault(); close(); }}>
      <div className="ac-modal-head"><div><span className="ac-eyebrow">가상 작업 확인</span><h2 id="ac-modal-title">{title}</h2></div><button className="ac-icon-button" aria-label="닫기" onClick={close}><X size={20}/></button></div>
      <p className="ac-modal-note">개발용 시안입니다. 실제 지급, 공지 전달, 데이터 삭제는 수행하지 않습니다.</p>
      {action.type === 'notice' ? <div className="ac-notice-fields"><label>대상<select value={noticeAudience} onChange={e => setNoticeAudience(e.target.value as Audience)}>{(['all', 'real', 'student'] as const).map(v => <option key={v} value={v}>{audienceNames[v]}</option>)}</select></label><label>제목<input maxLength={60} value={noticeTitle} onChange={e => setNoticeTitle(e.target.value)}/></label><label>내용<textarea maxLength={240} rows={3} value={noticeText} onChange={e => setNoticeText(e.target.value)}/></label><div className="ac-notice-preview"><Bell size={18}/><div><b>{noticeTitle || '공지 제목'}</b><p>{noticeText || '공지 내용'}</p></div></div></div> : <><div className="ac-target-summary"><span>DB 사용자 <b>{targets.filter(e => !isStudent(e)).length}개</b></span><span>학생 체험 <b>{targets.filter(isStudent).length}개</b></span></div><div className="ac-target-list">{targets.map(e => <div key={e.id}><span>{e.name}</span><b>{action.type === 'pay' ? formatKrw(e.amount) : action.type === 'experience' ? '학생 체험 신호' : '최초 설정 전'}</b></div>)}</div></>}
      {action.type === 'pay' && <div className="ac-safe"><Bell size={17}/> 수신 동의 {targets.filter(e => e.consent).length}개 · 미동의자는 입금만</div>}
      {action.type === 'reset' && <label className="ac-confirm">승인된 시연 계정만 초기화하는 시안입니다. 확인을 위해 ‘초기화’를 입력하세요.<input placeholder="초기화" value={confirmText} onChange={e => setConfirmText(e.target.value)}/></label>}
      <div className="ac-modal-footer"><button className="ac-secondary" onClick={close}>취소</button><button className={action.type === 'reset' ? 'ac-danger' : 'ac-primary'} disabled={blocked} onClick={submit}>{targets.length}개 {action.type === 'pay' ? '월급 지급' : action.type === 'experience' ? '학생 체험 시작' : action.type === 'notice' ? '시안 전송' : '시안 초기화'}</button></div>
    </dialog>;
}
