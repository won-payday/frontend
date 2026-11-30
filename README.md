# 우리WON 페이데이 · Frontend

우리WON뱅킹을 가정한 모바일 웹 화면입니다. 급여 입금 알림에서 시작해 생활비·대출상환·저축투자 배분, AI 질문·답변, 확정·모의 실행, 금융 캘린더 및 히스토리를 제공합니다. MVP는 월급만 대상으로 합니다.

- 관련 레포: [backend](https://github.com/won-payday/backend) · [infra](https://github.com/won-payday/infra)
- 팀 컨벤션(브랜치·커밋·PR·AI 협업 규칙): [노션 팀 컨벤션](https://app.notion.com/p/4213c9cbb5a480ecaf7df88391ea5bf6)

---

## 기술 스택

| 구분 | 기술 | 버전 |
|---|---|---|
| 런타임 | Node.js | 24 (LTS) |
| UI | React | 19.x |
| 빌드 | Vite | 생성 시 최신 안정판 고정 |
| 라우팅 | React Router | 생성 시 최신 안정판 고정 |
| 서버 데이터 | TanStack Query, axios | 생성 시 최신 안정판 고정 |
| 차트 | Recharts | 생성 시 최신 안정판 고정 |
| 스타일 | (Tailwind CSS 또는 CSS Modules 중 확정 후 기입) | |
| 코드 품질 | ESLint, Prettier | |
| 배포 | Nginx (정적 파일 + `/api` 리버스 프록시) | 버전 태그 고정 |

> 프로젝트 생성일에 확정한 정확한 버전을 `package.json`과 이 표에 적고, 프로젝트 기간 동안은 올리지 않습니다. 의존성 추가는 팀 합의 후 별도 PR로 올립니다.

---

## 시작하기

### 1. 필요한 것

- Node.js 24 (팀 전원 같은 버전)
- 로컬에서 실행 중인 backend (기본 `http://localhost:8080`)

### 2. 환경 변수

`.env.example`을 복사해 `.env.local`을 만듭니다. **`.env.local`은 커밋하지 않습니다.**

| 이름 | 설명 | 로컬 예시 |
|---|---|---|
| `VITE_API_BASE_URL` | API 기본 경로 | `/api/v1` |

로컬 개발에서는 `vite.config.js`의 프록시가 `/api` 요청을 backend로 넘깁니다. 배포 환경에서는 Nginx가 같은 역할을 합니다.

### 3. 실행

```bash
npm ci          # package-lock.json 그대로 설치
npm run dev     # http://localhost:5173
```

| 명령 | 내용 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 배포용 빌드 (`dist/`) |
| `npm run preview` | 빌드 결과 미리 보기 |
| `npm run lint` | ESLint 검사 |

---

## 화면 및 폴더 구조 (제안)

- `src/app`, `src/api`, `src/components`, `src/hooks`, `src/utils`: 공통 구성
- `src/features/onboarding`, `payday`, `allocation`, `execution`, `dashboard`: 최초 설정, 월급 입금, AI 배분, 실행, 대시보드
- `src/pages`: 화면 진입점

화면 ID 및 API는 팀 확정 명세에 맞춘다. 현재 저장소에는 React 앱이 아직 초기화되지 않았다. 초기 설치 및 lockfile 등록은 별도 작업이다.

---|---|
| 서비스 진입·동의 확인 | P01 P02 |
| 마이데이터 불러오기·추가 정보 등록 | P03 P04 |
| 대시보드 | P05 P18 |
| 목표·긴급 지출·재무정보 수정 | P06-1 P06-2 P06-3 |
| 분석 조건·결과 | P07 P08 P09 |
| 대안 비교·선택·계획 저장 | P10~P13 |
| 상품 연결·보고서·PB 상담 | P14 P15 P16 |

---

## 개발 규칙 요약

| 항목 | 규칙 |
|---|---|
| 브랜치 | `main`(배포) ← `develop`(통합) ← `feat/#이슈번호-설명` |
| 커밋·PR 제목 | `feat: 월급 배분 시작 화면 추가 (#31)` |
| merge | 작업 브랜치 → develop은 Squash, develop → main은 Merge commit |
| 리뷰 | 1명 이상 승인 + PR 검사·CI 통과 (빨간 X가 있으면 merge하지 않음) |
| 리뷰어 | PR을 열면 이채원(`cheiwonlee`)이 자동 지정됨 |
| 리뷰 시간 | 요청받으면 30분 안에 확인. 늦으면 Slack 호출 (호출에 짜증내지 않기) |
| API 연동 | 응답은 공통 형식 `{ success, data, error }`. API가 바뀌면 백엔드와 Swagger 기준으로 맞춤 |
| 화면 변경 | PR에 스크린샷 첨부 |
| AI 도구 | 작업 전 `AGENTS.md`를 따릅니다 |

---

## 배포

```
GitHub(main) → Jenkins(빌드) → Docker Hub(React 빌드 + Nginx 이미지) → AWS SSM → FE EC2 A/B
```

Nginx는 정적 파일을 서비스하고 `/api` 요청을 BE A/B로 넘깁니다(`nginx.conf`).
마일스톤마다 `main`에 태그와 Release를 남깁니다. (M1 v0.1.0 · M2 v0.2.0 · M3 v0.3.0 · 제출본 v1.0.0)

---

## 담당

| 영역 | 담당 |
|---|---|
| 프론트엔드 전체, 디자인 | 최낙준 |
| 리뷰 | 이채원 |
| 배포 설정(Dockerfile, nginx.conf, workflows) | 성루비 |

리뷰어는 `.github/workflows/auto-reviewer.yml`이 PR을 열 때 자동으로 지정합니다.
