import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { SessionContext } from '../../app/SessionContext';
import { server } from '../../test/server';
import { MenuUserLabel } from './MenuUserLabel';

it('인증된 계정의 이름에 님만 붙인다', async () => {
  server.use(http.get('*/api/v1/auth/profile', () =>
    HttpResponse.json({ success: true, data: { name: '홍길동' }, error: null })));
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
