import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { ConsentDetailPage, ConsentFlow, ConsentListPage } from './ConsentFlow';

function renderConsentPage(initialEntry = '/payday/consent', basePath = '/payday/consent') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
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

const itemNames = [/페이데이 서비스 이용약관/, /우리은행 · 수집·이용/, /우리카드 · 제3자 제공/, /우리투자증권 · 제3자 제공/];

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

it('일부만 동의하면 전체 동의가 부분 선택으로 표시되고, 전체 동의로 모두 켜고 끈다', async () => {
  const user = userEvent.setup();
  renderConsentList();
  const all = screen.getByRole('checkbox', { name: /전체 동의/ });

  await user.click(screen.getByRole('checkbox', { name: itemNames[1] }));
  expect(all).toBePartiallyChecked();

  await user.click(all);
  expect(all).toBeChecked();
  for (const name of itemNames) expect(screen.getByRole('checkbox', { name })).toBeChecked();

  await user.click(all);
  for (const name of itemNames) expect(screen.getByRole('checkbox', { name })).not.toBeChecked();
  expect(all).not.toBePartiallyChecked();
});

it('필수/선택 구분 배지를 표시하지 않는다', () => {
  renderConsentList();
  expect(screen.queryByText('필수')).not.toBeInTheDocument();
  expect(screen.queryByText('선택')).not.toBeInTheDocument();
});

it('동의 상세 링크 네 개를 현재 목록 경로 아래에 만든다', () => {
  renderConsentPage('/setup/consents', '/setup/consents');
  const links = screen.getAllByRole('link', { name: '내용 확인' });
  expect(links.map(link => link.getAttribute('href'))).toEqual(
    ['terms', 'bank', 'card', 'investment'].map(id => '/setup/consents/' + id),
  );
});
