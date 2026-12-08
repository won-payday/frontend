import userEvent from '@testing-library/user-event';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoginData } from '../../api/auth';
import { apiClient } from '../../api/client';
import { SessionContext } from '../../app/SessionContext';
import { server } from '../../test/server';
import { SignupPage } from './SignupPage';

const base = 'http://localhost:8080/api/v1';
const originalBaseURL = apiClient.defaults.baseURL;

const loginData: LoginData = {
  accessToken: 'signup-access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  user: { id: 'user-1', name: '새회원' },
};

function LoginProbe() {
  const { search, state } = useLocation();
  return (
    <>
      <p>로그인 화면</p>
      <p data-testid="login-location">{JSON.stringify({ search, state })}</p>
    </>
  );
}

function renderSignup({ liveAuth = false, isAuthenticated = false, path = '/signup' } = {}) {
  const signIn = vi.fn();
  render(
    <SessionContext.Provider value={{ isAuthenticated, liveAuth, signIn, signOut: vi.fn() }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/student/signup" element={<SignupPage student />} />
          <Route path="/login" element={<LoginProbe />} />
          <Route path="/" element={<p>홈 화면</p>} />
        </Routes>
      </MemoryRouter>
    </SessionContext.Provider>,
  );
  return { signIn };
}

const fields = {
  loginId: () => screen.getByRole('textbox', { name: '아이디' }),
  password: () => screen.getByLabelText('비밀번호'),
  confirm: () => screen.getByLabelText('비밀번호 확인'),
  name: () => screen.getByLabelText('이름'),
  submit: () => screen.getByRole('button', { name: '가입하기' }),
};

type FormValues = { loginId?: string; password?: string; confirm?: string; name?: string };

function fillForm({ loginId = 'NEWUSER1', password = 'secret-pass', confirm = password, name = '새회원' }: FormValues = {}) {
  fireEvent.change(fields.loginId(), { target: { value: loginId } });
  fireEvent.change(fields.password(), { target: { value: password } });
  fireEvent.change(fields.confirm(), { target: { value: confirm } });
  fireEvent.change(fields.name(), { target: { value: name } });
}

it('4개 입력칸과 안내 문구, 비활성 가입 버튼을 보여 준다', () => {
  renderSignup();

  expect(screen.getByRole('heading', { name: '회원가입' })).toBeInTheDocument();
  expect(fields.loginId()).toHaveAttribute('autocomplete', 'username');
  expect(fields.loginId()).toHaveAttribute('autocapitalize', 'characters');
  expect(fields.password()).toHaveAttribute('type', 'password');
  expect(fields.password()).toHaveAttribute('autocomplete', 'new-password');
  expect(fields.confirm()).toHaveAttribute('type', 'password');
  expect(fields.confirm()).toHaveAttribute('autocomplete', 'new-password');
  expect(screen.queryByRole('textbox', { name: '닉네임' })).not.toBeInTheDocument();
  expect(fields.name()).toHaveAttribute('placeholder', '이름을 입력해 주세요');
  expect(screen.getByText('우리WON뱅킹')).toBeInTheDocument();
  expect(screen.getByText('가입 전 확인해 주세요')).toBeInTheDocument();
  expect(screen.getByText('가입 시 체험용 금융 데이터가 자동으로 준비돼요.')).toBeInTheDocument();
  expect(screen.getByText('실제 계좌·이메일·전화번호는 입력하지 않아요.')).toBeInTheDocument();
  expect(screen.getByText('아이디·비밀번호 찾기는 지원하지 않아요. 꼭 기억해 주세요.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login');
  expect(fields.submit()).toBeDisabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('아이디의 소문자는 대문자로 바꾸고 영문·숫자 10자만 남긴다', () => {
  renderSignup();
  fireEvent.change(fields.loginId(), { target: { value: 'pay-가 day!12345678' } });

  expect(fields.loginId()).toHaveValue('PAYDAY1234');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
  ['7자', { password: 'abcdefg' }, '비밀번호는 8자 이상 입력해 주세요.', fields.password],
  ['공백만', { password: '        ' }, '공백만으로는 비밀번호를 만들 수 없어요.', fields.password],
  ['72바이트 초과', { password: 'a'.repeat(73) }, '비밀번호가 너무 길어요. 영문 기준 최대 72자이며, 한글 등은 더 짧게 입력해 주세요.', fields.password],
  ['확인 불일치', { password: 'secret-pass', confirm: 'secret-pas' }, '비밀번호가 일치하지 않아요.', fields.confirm],
])('%s이면 안내 문구를 보여 주고 가입 버튼을 막는다', (_, values, message, field) => {
  renderSignup();
  fillForm(values);

  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent(message);
  expect(field()).toHaveAttribute('aria-invalid', 'true');
  expect(field()).toHaveAttribute('aria-describedby', alert.id);
  expect(fields.submit()).toBeDisabled();
});

it('모든 값이 맞으면 가입 버튼을 활성화한다', () => {
  renderSignup();
  fillForm();
  expect(fields.submit()).toBeEnabled();
});

it.each(['김', '홍길동', 'AlexKim', '사용자1', 'A-B_2!', '가'.repeat(100)])('서비스 정책에 맞는 이름 %s는 가입을 막지 않는다', name => {
  renderSignup();
  fillForm({ name });
  expect(fields.submit()).toBeEnabled();
  expect(fields.name()).toHaveAttribute('aria-invalid', 'false');
});

it.each([
  ['   ', '이름을 입력해 주세요.'],
  ['Alex Kim', '이름은 공백 없이 입력해 주세요.'],
  ['홍 길동', '이름은 공백 없이 입력해 주세요.'],
  ['가'.repeat(101), '이름은 100자까지 입력할 수 있어요.'],
  ['A' + String.fromCharCode(127), '이름에 입력할 수 없는 문자가 있어요.'],
])('허용하지 않는 이름은 입력 안내를 표시하고 가입을 막는다', (name, message) => {
  renderSignup();
  fillForm({ name });
  expect(screen.getByRole('alert')).toHaveTextContent(message);
  expect(fields.submit()).toBeDisabled();
});

it('뒤로가기를 누르면 로그인 화면으로 이동한다', () => {
  renderSignup();
  fireEvent.click(screen.getByRole('button', { name: '뒤로가기' }));
  expect(screen.getByText('로그인 화면')).toBeInTheDocument();
});

it('뒤로가기로 로그인 화면에 갈 때 시작 화면 건너뛰기 state와 주소의 mock 값을 넘긴다', () => {
  renderSignup({ path: '/signup?mock=disabled' });
  fireEvent.click(screen.getByRole('button', { name: '뒤로가기' }));

  expect(JSON.parse(screen.getByTestId('login-location').textContent ?? '')).toEqual({
    search: '?mock=disabled',
    state: { skipSplash: true },
  });
});

it('로그인 링크로 돌아갈 때도 시작 화면 건너뛰기 state를 넘긴다', () => {
  renderSignup();
  fireEvent.click(screen.getByRole('link', { name: '로그인' }));

  expect(JSON.parse(screen.getByTestId('login-location').textContent ?? '')).toEqual({
    search: '',
    state: { skipSplash: true },
  });
});

it('이미 로그인되어 있으면 홈으로 보낸다', () => {
  renderSignup({ isAuthenticated: true });
  expect(screen.getByText('홈 화면')).toBeInTheDocument();
});

describe('시연 모드', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function finishMockRequest() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
  }

  it('요청 중에는 버튼을 막고 입력칸을 잠근 뒤 "가입 중…"을 보여 준다', async () => {
    const { signIn } = renderSignup();
    fillForm();
    fireEvent.click(fields.submit());

    const status = screen.getByRole('status', { name: '회원가입 진행 상태' });
    expect(status).toHaveTextContent('가입 중…');
    expect(status.closest('[aria-busy="true"]')).toBeNull();
    expect(fields.submit()).toBeDisabled();
    expect(fields.loginId()).toHaveAttribute('readonly');
    expect(fields.password()).toHaveAttribute('readonly');
    const loginLink = screen.getByRole('link', { name: '로그인' });
    expect(loginLink).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(loginLink);
    expect(screen.getByRole('heading', { name: '회원가입' })).toBeInTheDocument();
    // 중복 제출은 무시한다.
    fireEvent.submit(fields.submit().closest('form') as HTMLFormElement);

    await finishMockRequest();
    expect(signIn).toHaveBeenCalledOnce();
  });

  it('정상 입력이면 인자 없이 signIn을 호출한다', async () => {
    const { signIn } = renderSignup();
    fillForm();
    fireEvent.click(fields.submit());
    await finishMockRequest();

    expect(signIn).toHaveBeenCalledOnce();
    expect(signIn).toHaveBeenCalledWith();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each(['PAYDAY', 'PAYDAY2', 'P01'])('예약 아이디 %s는 사용할 수 없다고 안내하고 아이디를 바꾸면 문구를 지운다', async (loginId) => {
    const { signIn } = renderSignup();
    fillForm({ loginId });
    fireEvent.click(fields.submit());
    await finishMockRequest();

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('사용할 수 없는 아이디예요. 다른 아이디를 입력해 주세요.');
    expect(fields.loginId()).toHaveAttribute('aria-invalid', 'true');
    expect(fields.loginId()).toHaveAttribute('aria-describedby', alert.id);
    expect(signIn).not.toHaveBeenCalled();

    fireEvent.change(fields.loginId(), { target: { value: 'NEWUSER2' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fields.loginId()).toHaveAttribute('aria-invalid', 'false');
  });

  it.each([
    ['disabled', '회원가입을 준비하고 있어요. 잠시 후 다시 이용해 주세요.'],
    ['rate', '요청이 많아 잠시 가입할 수 없어요. 잠시 후 다시 시도해 주세요.'],
    ['limit', '지금은 체험 가입 인원이 모두 찼어요.'],
    ['error', '일시적인 오류가 생겼어요. 잠시 후 다시 시도해 주세요.'],
  ])('?mock=%s 이면 해당 문구를 보여 준다', async (scenario, message) => {
    const { signIn } = renderSignup({ path: `/signup?mock=${scenario}` });
    fillForm();
    fireEvent.click(fields.submit());
    await finishMockRequest();

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(signIn).not.toHaveBeenCalled();
    expect(fields.submit()).toBeEnabled();
  });
});

describe('실서버 모드', () => {
  beforeEach(() => {
    apiClient.defaults.baseURL = base;
    server.use(http.post(base + '/auth/signup/availability', () => HttpResponse.json({ success: true, data: { available: true }, error: null })));
  });

  afterEach(() => {
    apiClient.defaults.baseURL = originalBaseURL;
  });

  it('중복 확인 503을 아이디 필드 오류로 표시하고 재확인 전에는 가입을 막는다', async () => {
    server.use(http.post(base + '/auth/signup/availability', () =>
      HttpResponse.json({ success: false, data: null, error: { code: 'COMMON_503' } }, { status: 503 }),
    ));
    renderSignup({ liveAuth: true });
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('지금은 아이디 중복 확인을 이용할 수 없어요.');
    expect(fields.loginId()).toHaveAttribute('aria-describedby', alert.id);
    expect(fields.submit()).toBeDisabled();
    server.use(http.post(base + '/auth/signup/availability', () =>
      HttpResponse.json({ success: true, data: { available: true }, error: null }),
    ));
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    await vi.waitFor(() => expect(fields.submit()).toBeEnabled());
    expect(screen.getByText('사용할 수 있는 아이디예요.')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('가입에 성공하면 LoginData로 signIn을 호출하고 확인 값 없이 세 필드만 보낸다', async () => {
    let body: unknown;
    server.use(
      http.post(base + '/auth/signup', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true, data: loginData, error: null });
      }),
    );
    const { signIn } = renderSignup({ liveAuth: true });
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    await vi.waitFor(() => expect(fields.submit()).toBeEnabled());
    fireEvent.click(fields.submit());

    await vi.waitFor(() => expect(signIn).toHaveBeenCalledWith(loginData));
    expect(body).toEqual({ loginId: 'NEWUSER1', password: 'secret-pass', name: '새회원' });
    expect(Object.keys(body as object).sort()).toEqual(['loginId', 'name', 'password']);
  });

  it('응답을 받지 못하면 가입됐다고 추정하지 않고 확인 안내를 보여 준다', async () => {
    server.use(http.post(base + '/auth/signup', () => HttpResponse.error()));
    const { signIn } = renderSignup({ liveAuth: true });
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    await vi.waitFor(() => expect(fields.submit()).toBeEnabled());
    fireEvent.click(fields.submit());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '가입 결과를 확인하지 못했어요. 같은 아이디로 로그인해 보시고, 안 되면 잠시 후 다시 시도해 주세요.',
    );
    expect(signIn).not.toHaveBeenCalled();
    expect(fields.submit()).toBeEnabled();
  });

  it('500 응답이면 가입 결과 확인 안내가 아닌 일시적인 오류 문구를 보여 준다', async () => {
    server.use(
      http.post(base + '/auth/signup', () =>
        HttpResponse.json({ success: false, data: null, error: { code: 'COMMON_500' } }, { status: 500 }),
      ),
    );
    const { signIn } = renderSignup({ liveAuth: true });
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    await vi.waitFor(() => expect(fields.submit()).toBeEnabled());
    fireEvent.click(fields.submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('일시적인 오류가 생겼어요. 잠시 후 다시 시도해 주세요.');
    expect(signIn).not.toHaveBeenCalled();
    expect(fields.submit()).toBeEnabled();
  });

  it('실패 문구는 입력값을 바꾸면 사라진다', async () => {
    server.use(
      http.post(base + '/auth/signup', () =>
        HttpResponse.json({ success: false, data: null, error: { code: 'COMMON_400' } }, { status: 400 }),
      ),
    );
    renderSignup({ liveAuth: true });
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    await vi.waitFor(() => expect(fields.submit()).toBeEnabled());
    fireEvent.click(fields.submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('입력한 내용을 다시 확인해 주세요.');
    fireEvent.change(fields.loginId(), { target: { value: 'OTHERUSER' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

it('회원가입 비밀번호 표시를 각각 제어하고 영역을 벗어나면 숨긴다', () => {
  renderSignup();
  fillForm();
  const toggle = screen.getByRole('button', { name: '비밀번호 표시' });
  fireEvent.click(toggle);
  expect(fields.password()).toHaveAttribute('type', 'text');
  expect(fields.confirm()).toHaveAttribute('type', 'password');
  fireEvent.blur(toggle, { relatedTarget: fields.confirm() });
  expect(fields.password()).toHaveAttribute('type', 'password');
  const confirmToggle = screen.getByRole('button', { name: '비밀번호 확인 표시' });
  fireEvent.click(confirmToggle);
  expect(fields.confirm()).toHaveAttribute('type', 'text');
  fireEvent.blur(confirmToggle, { relatedTarget: fields.name() });
  expect(fields.confirm()).toHaveAttribute('type', 'password');
  expect(fields.submit()).toBeEnabled();
});

it('아이디 확인 완료 상태는 아이디를 수정하면 해제한다', async () => {
  renderSignup();
  fillForm();
  fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
  expect(await screen.findByRole('button', { name: '아이디 확인 완료' })).toBeDisabled();
  fireEvent.change(fields.loginId(), { target: { value: 'NEWUSER2' } });
  expect(screen.getByRole('button', { name: '아이디 중복 확인' })).toBeEnabled();
});

it('회원가입 비밀번호를 모두 지우면 표시 상태가 초기화된다', () => {
  renderSignup();
  fillForm();
  for (const [field, label] of [[fields.password, '비밀번호 표시'], [fields.confirm, '비밀번호 확인 표시']] as const) {
    fireEvent.click(screen.getByRole('button', { name: label }));
    fireEvent.change(field(), { target: { value: '' } });
    expect(field()).toHaveAttribute('type', 'password');
    expect(field()).toHaveAttribute('autocapitalize', 'none');
    fireEvent.change(field(), { target: { value: 'secret-pass' } });
    expect(field()).toHaveAttribute('type', 'password');
  }
});

it('다른 입력칸에서 비밀번호 표시 버튼을 누른 뒤 영역을 벗어나면 다시 숨긴다', async () => {
  const user = userEvent.setup();
  renderSignup();
  fillForm();
  for (const [field, label] of [[fields.password, '비밀번호 표시'], [fields.confirm, '비밀번호 확인 표시']] as const) {
    await user.click(fields.name());
    const toggle = screen.getByRole('button', { name: label });
    await user.click(toggle);
    expect(toggle).toHaveFocus();
    expect(field()).toHaveAttribute('type', 'text');
    await user.click(fields.name());
    expect(field()).toHaveAttribute('type', 'password');
  }
});


it('비밀번호와 확인을 하나의 입력 그룹으로 제공하고 중복 확인 안내를 아이디에 연결한다', () => {
  renderSignup({ liveAuth: true });
  const group = screen.getByRole('group', { name: '비밀번호 설정' });
  expect(group).toContainElement(fields.password());
  expect(group).toContainElement(fields.confirm());
  expect(group).not.toContainElement(fields.name());
  expect(fields.loginId()).toHaveAccessibleDescription('아이디 중복 확인 후 가입할 수 있어요.');
});


describe('학생 QR의 DB 회원가입 후보', () => {
  beforeEach(() => { apiClient.defaults.baseURL = base; });
  afterEach(() => { apiClient.defaults.baseURL = originalBaseURL; });

  it('학생 가입은 예약 형식으로 실제 중복 확인과 회원가입을 요청하며 별도 모드 헤더를 보낸다', async () => {
    const observed: Array<{ path: string; student: string | null; body: unknown }> = [];
    const cookieSession = { ...loginData, tokenType: 'Cookie', accessToken: '' };
    server.use(
      http.post(base + '/auth/signup/availability', async ({ request }) => {
        observed.push({ path: 'check', student: request.headers.get('X-Payday-Student'), body: await request.json() });
        return HttpResponse.json({ success: true, data: { available: true }, error: null });
      }),
      http.post(base + '/auth/signup', async ({ request }) => {
        observed.push({ path: 'signup', student: request.headers.get('X-Payday-Student'), body: await request.json() });
        return HttpResponse.json({ success: true, data: cookieSession, error: null });
      }),
    );
    const { signIn } = renderSignup({ liveAuth: true, path: '/student/signup' });
    expect(screen.getByRole('heading', { name: '학생 체험 회원가입' })).toBeInTheDocument();
    fillForm({ loginId: 'NEWUSER1' });
    expect(screen.getByRole('button', { name: '아이디 중복 확인' })).toBeDisabled();
    fillForm({ loginId: 'STUCLASS1' });
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    await vi.waitFor(() => expect(fields.submit()).toBeEnabled());
    fireEvent.click(fields.submit());
    await vi.waitFor(() => expect(signIn).toHaveBeenCalledWith(cookieSession));
    expect(observed).toEqual([
      { path: 'check', student: '1', body: { loginId: 'STUCLASS1' } },
      { path: 'signup', student: '1', body: { loginId: 'STUCLASS1', password: 'secret-pass', name: '새회원' } },
    ]);
    expect(await screen.findByText('홈 화면')).toBeInTheDocument();
  });

  it('서버 OFF나 기존 인증은 로컬 가입으로 대체하지 않는다', async () => {
    server.use(http.post(base + '/auth/signup/availability', () =>
      HttpResponse.json({ success: false, data: null, error: { code: 'PAYDAY_TEMPORARILY_UNAVAILABLE' } }, { status: 503 }),
    ));
    const { signIn } = renderSignup({ liveAuth: true, path: '/student/signup' });
    fillForm({ loginId: 'STUCLASS2' });
    fireEvent.click(screen.getByRole('button', { name: '아이디 중복 확인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('지금은 아이디 중복 확인을 이용할 수 없어요.');
    expect(fields.submit()).toBeDisabled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('기존 로그인 중에는 계정을 덮어쓰지 않는다', () => {
    const { signIn } = renderSignup({ liveAuth: true, isAuthenticated: true, path: '/student/signup' });
    expect(screen.getByRole('heading', { name: '이미 로그인되어 있어요' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '가입하기' })).not.toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('시안 모드에서 학생 계정을 임의로 생성하지 않는다', () => {
    const { signIn } = renderSignup({ liveAuth: false, path: '/student/signup' });
    expect(screen.getByRole('heading', { name: '학생 체험 준비 중' })).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });
});
