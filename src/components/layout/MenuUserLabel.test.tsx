import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { SessionContext } from '../../app/SessionContext';
import { server } from '../../test/server';
import { MenuUserLabel } from './MenuUserLabel';

it('인증된 계정의 로그인 아이디에 님만 붙인다', async () => {
  server.use(http.get('*/api/v1/auth/profile', () =>
    HttpResponse.json({ success: true, data: { loginId: 'NEWUSER1' }, error: null })));
  render(<QueryClientProvider client={new QueryClient()}>
    <SessionContext.Provider value={{ liveAuth: true, isAuthenticated: true, userId: 'user_42', signIn: vi.fn(), signOut: vi.fn() }}>
      <MenuUserLabel />
    </SessionContext.Provider>
  </QueryClientProvider>);
  const id = await screen.findByText('NEWUSER1', { exact: true });
  expect(id.tagName).toBe('STRONG');
  expect(id).toHaveStyle({ textDecoration: 'underline', fontWeight: '700' });
  expect(id.parentElement).toHaveTextContent('NEWUSER1님');
});
