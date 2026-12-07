import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useNavigate, useParams } from 'react-router-dom';

import { useSession } from '../../app/SessionContext';
import { grantConsent } from '../../api/consent';
import { newIdempotencyKey } from '../../api/onboarding';
import type { InstitutionCode } from '../../api/sync';
import { INSTITUTION_VIEWS } from './connect/institutions';

type ConsentId = 'terms' | 'bank' | 'card' | 'investment';
type ConsentState = Record<ConsentId, boolean>;
type ConsentContextValue = {
  consents: ConsentState;
  grants: Map<InstitutionCode, { key: string; consentId?: string }>;
  toggleConsent: (id: ConsentId) => void;
  toggleAll: (checked: boolean) => void;
};

const ConsentContext = createContext<ConsentContextValue | null>(null);
const initialConsents: ConsentState = { terms: false, bank: false, card: false, investment: false };
const consentOrder: ConsentId[] = ['terms', 'bank', 'card', 'investment'];

function isConsentId(value: string | undefined): value is ConsentId {
  return consentOrder.some((id) => id === value);
}

const consentDocuments: Record<ConsentId, {
  institution: string;
  recipient: string;
  title: string;
  type: string;
  purpose: string;
  items: string;
  period: string;
  decline: string;
}> = {
  terms: {
    institution: '우리은행',
    recipient: '해당 없음 (우리은행 자체 수집·이용)',
    title: '페이데이 서비스 이용약관',
    type: '서비스 약관',
    purpose: '우리WON 페이데이 서비스의 이용 조건과 제공 내용을 안내합니다.',
    items: '서비스 이용에 필요한 회원 식별 및 이용 정보',
    period: '약관 및 관련 정책 확정 후 기재',
    decline: '동의하지 않으면 페이데이를 이용할 수 없습니다.',
  },
  bank: {
    institution: '우리은행',
    recipient: '해당 없음 (우리은행 자체 수집·이용)',
    title: '개인(신용)정보 수집·이용 동의',
    type: '수집·이용',
    purpose: '월급 흐름과 생활비를 분석하고 페이데이 서비스를 제공합니다.',
    items: '입출금 내역, 계좌 잔액, 예·적금 및 대출정보',
    period: '확정 전 — 법률 검토 및 내부 기준 확인 필요',
    decline: '동의하지 않으면 우리은행 정보를 연결할 수 없어 페이데이를 시작할 수 없습니다.',
  },
  card: {
    institution: '우리카드',
    recipient: '우리은행',
    title: '개인(신용)정보 제3자 제공 동의',
    type: '제3자 제공',
    purpose: '카드 결제 예정금액과 소비 흐름을 반영한 금융정보 분석',
    items: '카드 이용내역, 결제 예정금액, 할부정보',
    period: '확정 전 — 법률 검토 및 내부 기준 확인 필요',
    decline: '동의하지 않으면 우리카드 정보를 연결할 수 없어 페이데이를 시작할 수 없습니다.',
  },
  investment: {
    institution: '우리투자증권',
    recipient: '우리은행',
    title: '개인(신용)정보 제3자 제공 동의',
    type: '제3자 제공',
    purpose: '증권 자산 현황을 반영한 금융정보 분석',
    items: '증권계좌, 보유상품, 평가금액, 거래내역',
    period: '확정 전 — 법률 검토 및 내부 기준 확인 필요',
    decline: '동의하지 않으면 우리투자증권 정보를 연결할 수 없어 페이데이를 시작할 수 없습니다.',
  },
};

function useConsent() {
  const context = useContext(ConsentContext);
  if (!context) throw new Error('ConsentFlow 내부에서만 사용할 수 있습니다.');
  return context;
}

export function ConsentFlow() {
  const [grants] = useState<ConsentContextValue['grants']>(() => new Map());
  const [consents, setConsents] = useState(initialConsents);
  const toggleConsent = (id: ConsentId) => setConsents((current) => ({ ...current, [id]: !current[id] }));
  const toggleAll = (checked: boolean) => setConsents({ terms: checked, bank: checked, card: checked, investment: checked });
  return (
    <ConsentContext.Provider value={{ consents, grants, toggleConsent, toggleAll }}>
      <Outlet />
    </ConsentContext.Provider>
  );
}

function ConsentRow({ id }: { id: ConsentId }) {
  const { consents, toggleConsent } = useConsent();
  const item = consentDocuments[id];
  return (
    <article className="consent-row">
      <div className="consent-row-main">
        <label className="consent-checkbox">
          <input checked={consents[id]} onChange={() => toggleConsent(id)} type="checkbox" />
          <span className="custom-checkbox" aria-hidden="true" />
          <span className="consent-label">
            <small>{item.institution} · {item.type}</small>
            <strong>{item.title}</strong>
          </span>
        </label>
      </div>
      <Link className="consent-detail-link" to={id}>내용 확인 <span aria-hidden="true">›</span></Link>
    </article>
  );
}

export function ConsentListPage() {
  const { consents, grants, toggleAll } = useConsent();
  const navigate = useNavigate();
  const allChecked = consentOrder.every((id) => consents[id]);
  const someChecked = consentOrder.some((id) => consents[id]);
  const allCheckboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // 일부만 동의한 경우 전체 동의 체크박스를 부분 선택 상태로 표시한다.
    if (allCheckboxRef.current) allCheckboxRef.current.indeterminate = someChecked && !allChecked;
  }, [someChecked, allChecked]);

  const { liveAuth } = useSession();
  const grantRequest = useRef<AbortController | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => grantRequest.current?.abort(), []);

  async function connectInstitutions() {
    if (!allChecked || grantRequest.current) return;
    if (!liveAuth) {
      navigate('/payday/connect', { state: { demoConsentComplete: true } });
      return;
    }
    const request = new AbortController();
    grantRequest.current = request;
    setSending(true);
    setError(null);
    try {
      const consentIds: string[] = [];
      const missing: string[] = [];
      for (const { code: institution, name } of INSTITUTION_VIEWS) {
        if (request.signal.aborted) return;
        const grant = grants.get(institution) ?? { key: newIdempotencyKey() };
        grants.set(institution, grant);
        if (!grant.consentId) {
          try {
            grant.consentId = await grantConsent(institution, grant.key, request.signal);
          } catch {
            if (request.signal.aborted) return;
            missing.push(name);
            continue;
          }
        }
        consentIds.push(grant.consentId);
      }
      if (request.signal.aborted) return;
      if (missing.length) {
        setError(`${missing.join('·')} 동의를 확인하지 못했어요. 다시 시도해 주세요.`);
      } else {
        navigate('/payday/connect', { state: { consentIds } });
      }
    } finally {
      grantRequest.current = null;
      if (!request.signal.aborted) setSending(false);
    }
  }

  return (
    <section className="consent-page" aria-labelledby="consent-title">
      <p className="eyebrow">우리WON 페이데이</p>
      <h1 id="consent-title">금융정보 활용에<br />동의해 주세요</h1>
      <p className="body-copy">우리은행·우리카드·우리투자증권 정보를 모두 연결해야 페이데이를 시작할 수 있어요.</p>
      <label className="consent-all" inert={sending}>
        <input checked={allChecked} onChange={(event) => toggleAll(event.target.checked)} ref={allCheckboxRef} type="checkbox" />
        <span className="custom-checkbox" aria-hidden="true" />
        <span><strong>전체 동의</strong><small>아래 항목을 모두 확인하고 동의합니다.</small></span>
      </label>
      <div className="consent-list" inert={sending}>
        {consentOrder.map((id) => <ConsentRow id={id} key={id} />)}
      </div>
      <p className="consent-notice">
        월급 흐름을 정확히 분석하려면 세 기관의 정보가 모두 필요해요.
        한 항목이라도 동의하지 않으면 금융정보를 연결할 수 없어요.
      </p>
      <p className="legal-demo-note">
        동의서의 법률 문구와 정보 보유기간은 확정 전입니다. 상세 화면의 내용은 개발용 예시이며 정식 동의서가 아닙니다.
      </p>
      <div className="consent-action">
        {error && <p role="alert">{error}</p>}
        <button className="button button--primary full-width" disabled={!allChecked || sending} onClick={connectInstitutions} type="button">
          {sending ? '동의 확인 중…' : allChecked ? (error ? '다시 시도' : '연결하기') : '모든 항목에 동의해 주세요'}
        </button>
      </div>
    </section>
  );
}

export function ConsentDetailPage() {
  const { consentId } = useParams();
  if (!isConsentId(consentId)) return <Navigate to="/payday/consent" replace />;
  const item = consentDocuments[consentId];

  return (
    <section className="consent-detail-page" aria-labelledby="consent-detail-title">
      <p className="eyebrow">금융정보 활용 동의</p>
      <h1 id="consent-detail-title">{item.institution}<br />{item.title}</h1>
      <span className="development-label">개발용 예시 · 정식 동의서 아님</span>
      <div className="legal-document">
        <DocumentSection title="정보를 제공하는 기관">{item.institution}</DocumentSection>
        <DocumentSection title="정보를 제공받는 기관">{item.recipient}</DocumentSection>
        <DocumentSection title="정보 수집·이용 또는 제공 목적">{item.purpose}</DocumentSection>
        <DocumentSection title="정보 제공 항목">{item.items}</DocumentSection>
        <DocumentSection title="정보 보유 및 이용기간">{item.period}</DocumentSection>
        <DocumentSection title="동의 거부 권리">동의를 거부할 권리가 있습니다.</DocumentSection>
        <DocumentSection title="동의 거부 시 제한 사항">{item.decline}</DocumentSection>
        <DocumentSection title="동의 철회 방법">서비스 내 설정 또는 우리은행 고객센터를 통해 철회를 요청할 수 있도록 기획 중입니다. 정확한 방법은 확정 후 안내합니다.</DocumentSection>
      </div>
      <p className="legal-demo-note">보유기간과 법률 문구는 내부 검토 후 확정해야 합니다.</p>
      <div className="consent-action consent-action--detail">
        <Link className="button button--primary full-width" to="/payday/consent">확인</Link>
      </div>
    </section>
  );
}

function DocumentSection({ title, children }: { title: string; children: string }) {
  return <section className="document-section"><h2>{title}</h2><p>{children}</p></section>;
}
