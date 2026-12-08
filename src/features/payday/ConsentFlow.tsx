import './consent-reading.css';
import { QuerySkeleton } from '../../components/ui/Skeleton';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { Link, Navigate, Outlet, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

import { useSession } from '../../app/SessionContext';
import { activeConsent, getTermsCatalog, getTermsStatus, grantConsent, grantServiceTerms, isTermsChanged, type DocumentId, type TermsCatalog } from '../../api/consent';
import { newIdempotencyKey } from '../../api/onboarding';
import { INSTITUTION_VIEWS } from './connect/institutions';

import { consentDocuments, consentOrder, documentIds, isConsentId, type ConsentId } from './consentDocuments';
type ConsentState = Record<ConsentId, boolean>;
type ConsentContextValue = {
  catalogNotice: string;
  detailReturnRef: MutableRefObject<ConsentId | null>;
  consents: ConsentState;
  grants: Map<DocumentId, { key: string; consentId?: string }>;
  catalog: TermsCatalog | null;
  reloadCatalog: (notice?: string) => void;
  toggleConsent: (id: ConsentId) => void;
  toggleAll: (checked: boolean) => void;
};

const ConsentContext = createContext<ConsentContextValue | null>(null);
const initialConsents: ConsentState = { terms: false, bank: false, card: false, investment: false };
function useConsent() {
  const context = useContext(ConsentContext);
  if (!context) throw new Error('ConsentFlow 내부에서만 사용할 수 있습니다.');
  return context;
}

export function ConsentFlow() {
  const { liveAuth, userId } = useSession();
  return <ConsentSession key={`${Boolean(liveAuth)}:${userId ?? ''}`} />;
}

function ConsentSession() {
  const [grants] = useState<ConsentContextValue['grants']>(() => new Map());
  const [consents, setConsents] = useState(initialConsents);
  const { liveAuth } = useSession();
  const [catalog, setCatalog] = useState<TermsCatalog | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [catalogNotice, setCatalogNotice] = useState('');
  const detailReturnRef = useRef<ConsentId | null>(null);
  const reloadCatalog = (notice?: string) => {
    if (notice) setCatalogNotice(notice);
    grants.clear();
    setConsents(initialConsents);
    setCatalog(null);
    setCatalogError(false);
    setAttempt(value => value + 1);
  };
  useEffect(() => {
    if (!liveAuth) return;
    const controller = new AbortController();
    void getTermsCatalog(controller.signal).then(value => {
      if (!controller.signal.aborted) setCatalog(value);
    }).catch(() => {
      if (!controller.signal.aborted) setCatalogError(true);
    });
    return () => controller.abort();
  }, [liveAuth, attempt]);
  const toggleConsent = (id: ConsentId) => setConsents((current) => ({ ...current, [id]: !current[id] }));
  const toggleAll = (checked: boolean) => setConsents({ terms: checked, bank: checked, card: checked, investment: checked });
  if (liveAuth && !catalog) return <section className="consent-page">
    {catalogError ? <><p role="alert">약관 정보를 확인하지 못했어요.</p><button className="button button--primary" onClick={() => reloadCatalog()} type="button">약관 다시 조회</button></> : <QuerySkeleton label="약관을 불러오는 중이에요." variant="payroll" />}
  </section>;
  return (
    <ConsentContext.Provider value={{ consents, grants, toggleConsent, toggleAll, catalog, reloadCatalog, catalogNotice, detailReturnRef }}>
      <Outlet />
    </ConsentContext.Provider>
  );
}

function ConsentRow({ id }: { id: ConsentId }) {
  const { consents, toggleConsent, catalog, detailReturnRef } = useConsent();
  const item = consentDocuments[id];
  const serverDoc = catalog?.enforced ? catalog.documents.find(doc => doc.documentId === documentIds[id]) : undefined;
  return (
    <article className="consent-row">
      <div className="consent-row-main">
        <label className="consent-checkbox">
          <input checked={consents[id]} onChange={() => toggleConsent(id)} type="checkbox" />
          <span className="custom-checkbox" aria-hidden="true" />
          <span className="consent-label">
            <strong>{serverDoc?.title ?? `${item.institution} ${item.title}`}</strong>
            <small>{item.institution} · {item.type}</small>
          </span>
        </label>
      </div>
      <Link className="consent-detail-link" id={`consent-link-${id}`} to={id} onClick={() => { detailReturnRef.current = id; }} aria-label={`${item.institution} ${serverDoc?.title ?? item.title} 내용 확인`}><ChevronRight aria-hidden="true" size={20} /></Link>
    </article>
  );
}

export function ConsentListPage() {
  const { consents, grants, toggleAll, catalog, reloadCatalog, catalogNotice, detailReturnRef } = useConsent();
  const navigate = useNavigate();
  const allChecked = consentOrder.every((id) => consents[id]);
  const checkedCount = consentOrder.filter(id => consents[id]).length;

  const { liveAuth } = useSession();
  const grantRequest = useRef<AbortController | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pageRef = useRef<HTMLElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = pageRef.current;
    const action = actionRef.current;
    if (!page || !action) return;
    const measure = () => page.style.setProperty('--consent-action-height', `${Math.ceil(action.getBoundingClientRect().height)}px`);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(action);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); page.style.removeProperty('--consent-action-height'); };
  }, [error, sending]);
  useLayoutEffect(() => {
    const id = detailReturnRef.current;
    detailReturnRef.current = null;
    if (id) pageRef.current?.querySelector<HTMLElement>(`#consent-link-${id}`)?.focus();
  }, [detailReturnRef]);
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
      if (catalog?.enforced) {
        const docs = catalog.documents;
        const service = docs.find(doc => doc.documentId === 'SERVICE_TERMS')!;
        let status = await getTermsStatus(request.signal);
        if (!activeConsent(status, service)) {
          let grant = grants.get('SERVICE_TERMS');
          if (!grant || grant.consentId) grant = { key: newIdempotencyKey() };
          grants.set('SERVICE_TERMS', grant);
          grant.consentId = await grantServiceTerms(service, grant.key, request.signal);
          status = await getTermsStatus(request.signal);
          if (!activeConsent(status, service)) throw new Error('서비스 이용약관의 현재 효력을 확인하지 못했어요.');
        }
        for (const { code: institution } of INSTITUTION_VIEWS) {
          if (request.signal.aborted) return;
          const doc = docs.find(item => item.documentId === institution)!;
          if (activeConsent(status, doc)) continue;
          let grant = grants.get(institution);
          if (!grant || grant.consentId) grant = { key: newIdempotencyKey() };
          grants.set(institution, grant);
          grant.consentId = await grantConsent(institution, grant.key, request.signal, doc);
        }
        status = await getTermsStatus(request.signal);
        const ids = INSTITUTION_VIEWS.map(({ code }) => activeConsent(status, docs.find(doc => doc.documentId === code)!));
        if (!status.ready || !activeConsent(status, service) || ids.some(id => !id) || new Set(ids).size !== 3) {
          reloadCatalog('동의 상태가 확인되지 않았어요. 약관을 다시 확인하고 동의해 주세요.');
          return;
        }
        if (!request.signal.aborted) navigate('/payday/connect', { state: { consentIds: ids } });
        return;
      }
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
    } catch (cause) {
      if (request.signal.aborted) return;
      if (isTermsChanged(cause)) {
        reloadCatalog('약관 내용이 변경되었어요. 변경된 약관을 확인하고 다시 동의해 주세요.');
        return;
      }
      setError('동의 상태를 확인하지 못했어요. 다시 시도해 주세요.');
    } finally {
      grantRequest.current = null;
      if (!request.signal.aborted) setSending(false);
    }
  }

  return (
    <section className="consent-page" ref={pageRef} aria-labelledby="consent-title">
      <header className="consent-intro">
        <h1 id="consent-title">금융정보 활용에 동의해 주세요</h1>
        <p className="body-copy">우리은행·우리카드·우리투자증권 정보를 모두 연결해야 페이데이를 시작할 수 있어요.</p>
      </header>
      {catalogNotice && <p className="consent-catalog-notice" role="status">{catalogNotice}</p>}
      <label className="consent-all" inert={sending}>
        <input checked={allChecked} disabled={sending} onChange={(event) => toggleAll(event.target.checked)} type="checkbox" />
        <span className="custom-checkbox" aria-hidden="true" />
        <span className="consent-all-copy"><strong>전체 동의하기</strong><small>아래 항목을 모두 확인하고 동의합니다.</small></span>
        <span className="consent-count" aria-hidden="true">{checkedCount}/{consentOrder.length}</span>
      </label>
      <p className="consent-selection-status visually-hidden" role="status" aria-atomic="true">{consentOrder.length}개 항목 중 {checkedCount}개 동의</p>
      <div className="consent-list" inert={sending} aria-busy={sending}>
        <section className="consent-group" aria-labelledby="consent-group-service">
          <h2 className="consent-group-title" id="consent-group-service">서비스 이용 동의</h2>
          {consentOrder.filter((id) => id === 'terms').map((id) => <ConsentRow id={id} key={id} />)}
        </section>
        <section className="consent-group" aria-labelledby="consent-group-credit">
          <h2 className="consent-group-title" id="consent-group-credit">개인(신용)정보 동의</h2>
          {consentOrder.filter((id) => id !== 'terms').map((id) => <ConsentRow id={id} key={id} />)}
        </section>
      </div>
      <p className="consent-notice">
        월급 흐름을 정확히 분석하려면 세 기관의 정보가 모두 필요해요.
        한 항목이라도 동의하지 않으면 금융정보를 연결할 수 없어요.
      </p>
      <p className="legal-demo-note">
        {catalog?.enforced ? '교육용 모의 금융정보 연계 서비스입니다.' : '동의서의 법률 문구와 정보 보유기간은 확정 전입니다. 상세 화면의 내용은 개발용 예시이며 정식 동의서가 아닙니다.'}
      </p>
      <div className="consent-action" ref={actionRef}>
        <span className="consent-submit-status" role="status">{sending ? '동의 내역을 확인하고 있어요.' : ''}</span>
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
  const { catalog, detailReturnRef } = useConsent();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (isConsentId(consentId)) {
      detailReturnRef.current = consentId;
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [consentId, detailReturnRef]);
  if (!isConsentId(consentId)) return <Navigate to="/payday/consent" replace />;
  const item = consentDocuments[consentId];
  const serverDoc = catalog?.enforced ? catalog.documents.find(doc => doc.documentId === documentIds[consentId]) : undefined;

  return (
    <section className="consent-detail-page consent-reading-product" aria-labelledby="consent-detail-title">
      <p className="eyebrow">금융정보 활용 동의</p>
      <h1 id="consent-detail-title" ref={headingRef} tabIndex={-1}>{serverDoc ? serverDoc.title : <>{item.institution}<br />{item.title}</>}</h1>
      <div className={consentId === 'terms' ? 'legal-document legal-document--terms' : 'legal-document'}>
        {serverDoc ? <><p className="legal-document-title">{serverDoc.title}</p><p className="legal-document-body">{serverDoc.body}</p></> : <>
        <p className="legal-document-title">&lt; {item.title} &gt;</p>
        <DocumentSection title="정보를 제공하는 기관">{item.institution}</DocumentSection>
        <DocumentSection title="정보를 제공받는 기관">{item.recipient}</DocumentSection>
        <DocumentSection title="정보 수집·이용 또는 제공 목적">{item.purpose}</DocumentSection>
        <DocumentSection title="정보 제공 항목">{item.items}</DocumentSection>
        <DocumentSection title="정보 보유 및 이용기간">{item.period}</DocumentSection>
        <DocumentSection title="동의 거부 권리">귀하는 개인(신용)정보 수집·이용 및 제공에 대한 동의를 거부할 권리가 있습니다.</DocumentSection>
        <DocumentSection title="동의 거부 시 제한 사항">{item.decline}</DocumentSection>
        <DocumentSection title="동의 철회 방법">교육용 예시이며 실제 금융기관에서 동의를 철회하는 절차를 제공하지 않습니다.</DocumentSection>
        </>}
      </div>
      <div className="consent-action consent-action--detail">
        <Link className="button button--primary full-width" to="/payday/consent">확인</Link>
      </div>
    </section>
  );
}

function DocumentSection({ title, children }: { title: string; children: string }) {
  return <section className="document-section"><h2>{title}</h2><p>{children}</p></section>;
}
