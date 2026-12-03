import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it } from 'vitest';
import { PaydayIntroPage } from './PaydayIntroPage';

it('소개 문구와 세 친구를 보여주고, 만나보기를 누르면 서비스 소개로 이동한다', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/payday/intro']}>
      <Routes>
        <Route path="/payday/intro" element={<PaydayIntroPage />} />
        <Route path="/payday/tour" element={<h1>서비스 소개</h1>} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('월급날이기다려지는 이유');
  expect(screen.getByRole('img', { name: '푸딩, 위비, 두지 세 친구' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '페이데이 만나보기' }));
  expect(screen.getByRole('heading', { name: '서비스 소개' })).toBeInTheDocument();
});
