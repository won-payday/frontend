import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { MenuSearchPage } from './MenuSearchPage';

const historyKey = 'payday-menu-search:preview';
function mount() {
  return render(<MemoryRouter><MenuSearchPage /></MemoryRouter>);
}
afterEach(() => {
  sessionStorage.removeItem(historyKey);
  vi.restoreAllMocks();
});

it('검색 결과가 없으면 검색어를 초기화하고 다시 입력할 수 있다', () => {
  mount();
  const input = screen.getByRole('textbox', { name: '메뉴 검색어' });
  fireEvent.change(input, { target: { value: '존재하지않는서비스' } });
  expect(screen.getByText('검색 결과가 없어요.', { exact: false })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '검색어 다시 입력' }));
  expect(input).toHaveValue('');
  expect(input).toHaveFocus();
});

it('한글 조합 중에는 검색 제출로 포커스를 잃지 않는다', () => {
  mount();
  const input = screen.getByRole('textbox', { name: '메뉴 검색어' });
  input.focus();
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: '월급' } });
  fireEvent.submit(screen.getByRole('search'));
  expect(input).toHaveFocus();
  expect(sessionStorage.getItem(historyKey)).toBeNull();
  fireEvent.compositionEnd(input);
  fireEvent.submit(screen.getByRole('search'));
  expect(sessionStorage.getItem(historyKey)).toBe(JSON.stringify(['월급']));
});

it('최근 검색어 삭제 후 제목으로 포커스를 복원한다', () => {
  sessionStorage.setItem(historyKey, JSON.stringify(['월급', '페이데이']));
  mount();
  const region = screen.getByRole('region', { name: '최근 검색어' });
  fireEvent.click(within(region).getByRole('button', { name: '월급 검색 기록 삭제' }));
  expect(within(region).queryByRole('button', { name: /^월급$/ })).not.toBeInTheDocument();
  expect(within(region).getByRole('heading', { name: '최근 검색어' })).toHaveFocus();
  expect(sessionStorage.getItem(historyKey)).toBe(JSON.stringify(['페이데이']));
});

it('지원하지 않는 임의 검색어를 저장하지 않는다', () => {
  mount();
  const input = screen.getByRole('textbox', { name: '메뉴 검색어' });
  fireEvent.change(input, { target: { value: '월급 임의문자열' } });
  fireEvent.submit(screen.getByRole('search'));
  expect(sessionStorage.getItem(historyKey)).toBeNull();
});

it('조합 중 Enter 및 브라우저 IME 키 이벤트의 기본 제출을 막는다', () => {
  mount();
  const input = screen.getByRole('textbox', { name: '메뉴 검색어' });
  fireEvent.compositionStart(input);
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
  fireEvent.compositionEnd(input);
  expect(fireEvent.keyDown(input, { key: 'Enter', isComposing: true })).toBe(false);
  expect(fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })).toBe(false);
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
});

it('검색 건수 안내 영역은 첫 입력 이전부터 같은 요소로 유지한다', () => {
  mount();
  const status = screen.getByRole('status', { name: '검색 결과 안내' });
  expect(status).toBeEmptyDOMElement();
  fireEvent.change(screen.getByRole('textbox', { name: '메뉴 검색어' }), { target: { value: '월급' } });
  expect(screen.getByRole('status', { name: '검색 결과 안내' })).toBe(status);
  expect(status).toHaveTextContent('검색 결과 1건');
});
