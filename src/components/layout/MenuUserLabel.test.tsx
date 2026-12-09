import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { SessionContext } from '../../app/SessionContext';
import { server } from '../../test/server';
import { MenuUserLabel } from './MenuUserLabel';

it('인증된 계정의 이름에 님만 붙인다', async () => {
  server.use(http.get('*/api/v1/auth/profile', () =>
    HttpResponse.json({ success: true, data: { userId: 'user_42', name: '홍길동' }, error: null })));
  render(<QueryClientProvider client={new QueryClient()}>
    <SessionContext.Provider value={{ liveAuth: true, isAuthenticated: true, userId: 'user_42', signIn: vi.fn(), signOut: vi.fn() }}>
      <MenuUserLabel />
    </SessionContext.Provider>
  </QueryClientProvider>);
  const name = await screen.findByText('홍길동', { exact: true });
  expect(name.tagName).toBe('STRONG');
  expect(name).toHaveStyle({ textDecoration: 'underline', fontWeight: '700' });
  expect(name.parentElement).toHaveTextContent('홍길동님');
});

it.each([{ userId: 'user_99', name: '다른회원' }, { name: '다른회원' }])('소유자 불일치 또는 누락 시 이름을 표시하거나 캐시에 저장하지 않는다 (%j)', async (data) => {
  server.use(http.get('*/api/v1/auth/profile', () =>
    HttpResponse.json({ success: true, data, error: null })));
  const client = new QueryClient();
  render(<QueryClientProvider client={client}>
    <SessionContext.Provider value={{ liveAuth: true, isAuthenticated: true, userId: 'user_42', signIn: vi.fn(), signOut: vi.fn() }}>
      <MenuUserLabel />
    </SessionContext.Provider>
  </QueryClientProvider>);
  await waitFor(() => expect(client.getQueryState(['auth-profile', 'user_42'])?.status).toBe('success'));
  expect(client.getQueryData(['auth-profile', 'user_42'])).toBeNull();
  expect(screen.getByText('회원님')).toBeInTheDocument();
  expect(screen.queryByText('다른회원')).not.toBeInTheDocument();
});
