import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { server } from '../test/server';
import { RequireQrSetup } from './RequireQrSetup';
import { SessionContext } from './SessionContext';

function renderGate(fixedPayroll = true, path = '/dashboard') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <SessionContext.Provider value={{ isAuthenticated: true, fixedPayroll, userId: 'user_1', signIn: () => undefined, signOut: () => undefined }}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<RequireQrSetup />}>
              <Route path="/dashboard" element={<h1>캘린더</h1>} />
              <Route path="/allocation" element={<h1>이전 분석</h1>} />
            </Route>
            <Route path="/payday/consent" element={<h1>마이데이터 동의</h1>} />
            <Route path="/onboarding" element={<h1>최초 설정</h1>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </SessionContext.Provider>,
  );
}

it.each([
  ['CONNECT', '/dashboard', '마이데이터 동의'],
  ['SETTINGS', '/dashboard', '최초 설정'],
  ['CONNECT', '/allocation?runId=old', '마이데이터 동의'],
  ['SETTINGS', '/allocation?runId=old', '최초 설정'],
] as const)('QR 초기화 후 %s 상태에서 이전 주소 %s는 %s로 이동한다', async (next, path, destination) => {
  server.use(http.get('*/api/v1/entry', () => HttpResponse.json({ success: true, data: { next, completed: false }, error: null })));
  renderGate(true, path);
  expect(await screen.findByRole('heading', { name: destination })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '캘린더' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '이전 분석' })).not.toBeInTheDocument();
});

it('QR 설정 완료 고객은 기존 캘린더를 사용할 수 있다', async () => {
  server.use(http.get('*/api/v1/entry', () => HttpResponse.json({ success: true, data: { next: 'DASHBOARD', completed: true }, error: null })));
  renderGate();
  expect(await screen.findByRole('heading', { name: '캘린더' })).toBeInTheDocument();
});

it('서버 진입 상태 조회 실패 시 이전 캘린더를 표시하지 않는다', async () => {
  server.use(http.get('*/api/v1/entry', () => new HttpResponse(null, { status: 503 })));
  renderGate();
  expect(await screen.findByText('최초 설정 상태를 확인하지 못했어요.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '캘린더' })).not.toBeInTheDocument();
});

it('일반 고객의 기존 경로는 추가 진입 조회 없이 유지한다', () => {
  renderGate(false);
  expect(screen.getByRole('heading', { name: '캘린더' })).toBeInTheDocument();
});
