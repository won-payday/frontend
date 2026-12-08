import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server';
import { apiClient } from '../../api/client';
import { DOCUMENT_IDS, type TermsDocument } from '../../api/consent';
import { SessionContext } from '../../app/SessionContext';
import { useLocation } from 'react-router-dom';
import { ConsentDetailPage, ConsentFlow, ConsentListPage } from './ConsentFlow';

function HistoryBack() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(-1)}>테스트 뒤로가기</button>;
}

function renderConsentPage(initialEntry = '/payday/consent', basePath = '/payday/consent') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <HistoryBack />
      <Routes>
        <Route path={basePath} element={<ConsentFlow />}>
          <Route index element={<ConsentListPage />} />
          <Route path=":consentId" element={<ConsentDetailPage />} />
        </Route>
        <Route path="/payday/connect" element={<h1>기관 연결</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderConsentList() {
  return renderConsentPage('/payday/consent');
}

const itemNames = [/페이데이 서비스 이용약관/, /우리은행 개인\(신용\)정보 수집·이용/, /우리카드 개인\(신용\)정보 제3자 제공/, /우리투자증권 개인\(신용\)정보 제3자 제공/];

it('정상적인 동의서 ID로 상세 내용을 표시한다', () => {
  renderConsentPage('/payday/consent/terms');

  expect(screen.getByRole('heading', { name: '우리은행 페이데이 서비스 이용약관' })).toBeInTheDocument();
});

it.each(['invalid', 'constructor', 'toString', '__proto__'])(
  '%s 동의서 ID는 동의 목록으로 이동시킨다',
  (consentId) => {
    renderConsentPage(`/payday/consent/${consentId}`);

    expect(screen.getByRole('heading', { name: '금융정보 활용에 동의해 주세요' })).toBeInTheDocument();
  },
);

it('세 기관 항목을 모두 동의해야 연결하기 버튼이 활성화된다', async () => {
  const user = userEvent.setup();
  renderConsentList();

  expect(screen.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  for (const name of itemNames.slice(0, 3)) await user.click(screen.getByRole('checkbox', { name }));
  expect(screen.getByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();

  await user.click(screen.getByRole('checkbox', { name: itemNames[3] }));
  await user.click(screen.getByRole('button', { name: '연결하기' }));
  expect(screen.getByRole('heading', { name: '기관 연결' })).toBeInTheDocument();
});

it('일부만 동의하면 전체 동의는 미선택이며 전체 동의로 모두 켜고 끈다', async () => {
  const user = userEvent.setup();
  renderConsentList();
  const all = screen.getByRole('checkbox', { name: /전체 동의/ });

  await user.click(screen.getByRole('checkbox', { name: itemNames[1] }));
  expect(all).not.toBeChecked();
  expect(screen.getByText('4개 항목 중 1개 동의')).toBeInTheDocument();
  expect(all).not.toBePartiallyChecked();

  await user.click(all);
  expect(all).toBeChecked();
  for (const name of itemNames) expect(screen.getByRole('checkbox', { name })).toBeChecked();

  await user.click(all);
  for (const name of itemNames) expect(screen.getByRole('checkbox', { name })).not.toBeChecked();
  expect(all).not.toBePartiallyChecked();
});

it('네 약관 모두 필수임을 표시하고 선택 약관을 만들지 않는다', () => {
  renderConsentList();
  const group = screen.getByRole('group', { name: '필수 약관' });
  expect(screen.getByText('필수 약관 4개')).toBeInTheDocument();
  for (const name of itemNames) expect(group).toContainElement(screen.getByRole('checkbox', { name }));
  expect(screen.queryByText('선택')).not.toBeInTheDocument();
  expect(screen.queryByText('실제 금융기관 연결이나 금융 거래는 이루어지지 않아요.')).not.toBeInTheDocument();
  expect(screen.queryByText('약관은 예시이며 정식 동의서가 아니에요.')).not.toBeInTheDocument();
  expect(screen.queryByText('페이데이 이용에 필요한 약관을 확인해 주세요.')).not.toBeInTheDocument();
  expect(screen.queryByText('모든 약관에 동의해야 금융정보를 연결할 수 있어요.')).not.toBeInTheDocument();
});

it('동의 상세 링크 네 개를 현재 목록 경로 아래에 만든다', () => {
  renderConsentPage('/setup/consents', '/setup/consents');
  const links = screen.getAllByRole('link', { name: /내용 확인$/ });
  expect(links).toHaveLength(4);
  expect(links[0]).toHaveAccessibleName('우리은행 페이데이 서비스 이용약관 내용 확인');
  expect(links[1]).toHaveAccessibleName('우리은행 개인(신용)정보 수집·이용 동의 내용 확인');
  expect(links[2]).toHaveAccessibleName('우리카드 개인(신용)정보 제3자 제공 동의 내용 확인');
  expect(links[3]).toHaveAccessibleName('우리투자증권 개인(신용)정보 제3자 제공 동의 내용 확인');
  expect(links.map(link => link.getAttribute('href'))).toEqual(
    ['terms', 'bank', 'card', 'investment'].map(id => '/setup/consents/' + id),
  );
});

const base = 'http://localhost:8080/api/v1';
const originalBase = apiClient.defaults.baseURL;
beforeEach(() => { apiClient.defaults.baseURL = base; });
afterEach(() => { apiClient.defaults.baseURL = originalBase; });

function liveConsentPage(initialEntry = '/payday/consent') {
  return render(<SessionContext.Provider value={{ isAuthenticated: true, liveAuth: true, userId: 'customer-1', signIn: () => undefined, signOut: () => undefined }}>
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/payday/consent" element={<ConsentFlow />}>
          <Route index element={<ConsentListPage />} />
          <Route path=":consentId" element={<ConsentDetailPage />} />
        </Route>
        <Route path="/payday/connect" element={<Connected />} />
      </Routes>
    </MemoryRouter>
  </SessionContext.Provider>);
}
function Connected() {
  const location = useLocation();
  return <><h1>기관 연결</h1><output>{JSON.stringify(location.state)}</output></>;
}
function termsFixture(options: { failCard?: boolean; change?: boolean; invalidFinal?: boolean } = {}) {
  let version = 'demo-v2';
  let changed = false;
  let failed = false;
  const active = new Set<string>();
  const calls: { id: string; key: string | null; body: unknown }[] = [];
  const docs = (): TermsDocument[] => DOCUMENT_IDS.map((documentId, index) => ({
    documentId, title: documentId + ' 서버 약관', body: '서버 원문 ' + version,
    version, documentHash: String(index + (version === 'demo-v2' ? 1 : 5)).repeat(64),
    required: true, scopes: documentId === 'SERVICE_TERMS' ? [] : ['ACCOUNT'],
    validitySeconds: documentId === 'SERVICE_TERMS' ? null : 86400,
  }));
  const ok = (data: unknown) => HttpResponse.json({ success: true, data, error: null });
  server.use(
    http.get(base + '/consents/documents', () => ok({ enforced: true, documents: docs() })),
    http.get(base + '/consents/status', () => ok({ enforced: true, ready: active.size === 4, consents: docs().map(d => {
      const valid = active.has(d.documentId) && !(options.invalidFinal && active.size === 4 && d.documentId === 'CARD');
      return { documentId: d.documentId, state: valid ? 'ACTIVE' : 'NOT_ACCEPTED', active: valid, consentId: valid ? 'id-' + d.documentId : null, termsVersion: valid ? d.version : null, documentHash: valid ? d.documentHash : null, scopes: valid ? d.scopes : [] };
    }) })),
    http.post(base + '/consents/service-terms', async ({ request }) => {
      const body = await request.json();
      calls.push({ id: 'SERVICE_TERMS', key: request.headers.get('Idempotency-Key'), body });
      if (options.change && !changed) {
        changed = true; version = 'demo-v3'; active.clear();
        return HttpResponse.json({ success: false, data: null, error: { code: 'TERMS_DOCUMENT_CHANGED' } }, { status: 409 });
      }
      active.add('SERVICE_TERMS');
      return ok({ consentId: 'id-SERVICE_TERMS', termsVersion: version, documentHash: docs()[0].documentHash, accepted: true });
    }),
    http.post(base + '/consents', async ({ request }) => {
      const body = await request.json() as { institution: string };
      const id = body.institution;
      calls.push({ id, key: request.headers.get('Idempotency-Key'), body });
      if (options.failCard && id === 'CARD' && !failed) {
        failed = true;
        return HttpResponse.error();
      }
      active.add(id);
      return ok({ institution: id, consentId: 'id-' + id, active: true });
    }),
  );
  return { calls, docs };
}
it('서버 약관 제목과 기관명을 상세 링크 이름에 반영한다', async () => {
  termsFixture();
  liveConsentPage();
  for (const name of [
    '우리은행 SERVICE_TERMS 서버 약관 내용 확인',
    '우리은행 BANK 서버 약관 내용 확인',
    '우리카드 CARD 서버 약관 내용 확인',
    '우리투자증권 SECURITIES 서버 약관 내용 확인',
  ]) {
    expect(await screen.findByRole('link', { name })).toHaveAccessibleName(name);
  }
});

async function acceptAll() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('checkbox', { name: /전체 동의/ }));
  await user.click(screen.getByRole('button', { name: '연결하기' }));
  return user;
}

it('신규 약관 원문을 표시하고 서비스 먼저, 세 기관 개별 키로 접수한다', async () => {
  const { calls, docs } = termsFixture();
  liveConsentPage('/payday/consent/terms');
  const user = userEvent.setup();
  expect(await screen.findByText('서버 원문 demo-v2')).toBeInTheDocument();
  expect(screen.getAllByText('SERVICE_TERMS 서버 약관')).toHaveLength(1);
  await user.click(screen.getByRole('link', { name: '확인' }));
  await acceptAll();
  expect(await screen.findByRole('heading', { name: '기관 연결' })).toBeInTheDocument();
  expect(calls.map(c => c.id)).toEqual(DOCUMENT_IDS);
  expect(new Set(calls.map(c => c.key)).size).toBe(4);
  expect(calls.every(c => Boolean(c.key))).toBe(true);
  expect(calls.map(c => c.body)).toEqual(docs().map(d => ({
    termsVersion: d.version, documentHash: d.documentHash, accepted: true,
    ...(d.documentId !== 'SERVICE_TERMS' && { institution: d.documentId, scopes: d.scopes }),
  })));
  expect(screen.getByText(JSON.stringify({ consentIds: ['id-BANK', 'id-CARD', 'id-SECURITIES'] }))).toBeInTheDocument();
});

it('기관 접수 실패 후 기존 활성 동의는 생략하고 실패 요청 키를 재사용한다', async () => {
  const { calls } = termsFixture({ failCard: true });
  liveConsentPage();
  const user = await acceptAll();
  await user.click(await screen.findByRole('button', { name: '다시 시도' }));
  expect(await screen.findByRole('heading', { name: '기관 연결' })).toBeInTheDocument();
  expect(calls.map(c => c.id)).toEqual(['SERVICE_TERMS', 'BANK', 'CARD', 'CARD', 'SECURITIES']);
  expect(calls[2].key).toBe(calls[3].key);
});

it('약관 변경 시 자동 재접수 없이 체크를 초기화하고 새로운 키로 재동의한다', async () => {
  const { calls } = termsFixture({ change: true });
  liveConsentPage();
  await acceptAll();
  const all = await screen.findByRole('checkbox', { name: /전체 동의/ });
  expect(all).not.toBeChecked();
  expect(screen.getByText('약관 내용이 변경되었어요. 변경된 약관을 확인하고 다시 동의해 주세요.')).toBeInTheDocument();
  expect(calls).toHaveLength(1);
  await acceptAll();
  expect(await screen.findByRole('heading', { name: '기관 연결' })).toBeInTheDocument();
  expect(calls[0].key).not.toBe(calls[1].key);
  expect(calls[1].body).toMatchObject({ termsVersion: 'demo-v3' });
});

it('접수 영수증이 성공해도 최종 상태에 비활성 기관이 있으면 연결하지 않는다', async () => {
  const { calls } = termsFixture({ invalidFinal: true });
  liveConsentPage();
  await acceptAll();
  expect(await screen.findByRole('button', { name: '모든 항목에 동의해 주세요' })).toBeDisabled();
  expect(calls).toHaveLength(4);
  expect(screen.getByText('동의 상태가 확인되지 않았어요. 약관을 다시 확인하고 동의해 주세요.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '기관 연결' })).not.toBeInTheDocument();
});

it('약관 상세를 확인하고 돌아오면 해당 링크에 포커스를 복원하고 선택 상태는 유지한다', async () => {
  const user = userEvent.setup();
  renderConsentList();
  await user.click(screen.getByRole('checkbox', { name: itemNames[1] }));
  const name = '우리카드 개인(신용)정보 제3자 제공 동의 내용 확인';
  await user.click(screen.getByRole('link', { name }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  await user.click(screen.getByRole('link', { name: '확인' }));
  expect(screen.getByRole('link', { name })).toHaveFocus();
  expect(screen.getByRole('checkbox', { name: itemNames[1] })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: itemNames[2] })).not.toBeChecked();
  await user.click(screen.getByRole('button', { name: '테스트 뒤로가기' }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  await user.click(screen.getByRole('link', { name: '확인' }));
  expect(screen.getByRole('link', { name })).toHaveFocus();
  expect(screen.getByRole('checkbox', { name: itemNames[1] })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: itemNames[2] })).not.toBeChecked();
});


it('개별 약관은 숨겨진 커스텀 표시가 아닌 독립 체크박스를 사용하고 원문 이동은 동의 상태를 바꾸지 않는다', async () => {
  const user = userEvent.setup();
  renderConsentList();
  for (const name of itemNames) {
    const control = screen.getByRole('checkbox', { name });
    expect(control).toHaveClass('consent-item-control');
    expect(control).toBeVisible();
    expect(control.closest('label')).toHaveClass('consent-item-choice');
    expect(control.parentElement?.querySelector('.custom-checkbox')).toBeNull();
    expect(control).not.toBeChecked();
  }
  await user.click(screen.getByRole('checkbox', { name: itemNames[0] }));
  await user.click(screen.getAllByRole('link', { name: /내용 확인$/ })[1]);
  await user.click(screen.getByRole('link', { name: '확인' }));
  expect(screen.getByRole('checkbox', { name: itemNames[0] })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: itemNames[1] })).not.toBeChecked();
});
