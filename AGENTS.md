# AGENTS.md · frontend

이 파일은 이 레포에서 일하는 AI 코딩 도구(Claude Code, Cursor, Copilot, Codex 등)가 따를 규칙입니다.
사람용 설명은 README.md, 공통 규칙은 [조직 CONTRIBUTING.md](https://github.com/won-payday/.github/blob/main/CONTRIBUTING.md)에 있습니다. [공통 AGENTS.md](https://github.com/won-payday/.github/blob/main/AGENTS.md)도 읽습니다. 공통 PR #4 병합 전에는 [기존 Notion 합의](https://app.notion.com/p/4213c9cbb5a480ecaf7df88391ea5bf6) 및 최신 팀 결정이 기준이며 [개정 PR](https://github.com/won-payday/.github/pull/4)을 참조합니다.

## 작업 시작 전 필수 확인 (모든 AI 도구 및 GitHub API 작업)

- 반드시 현재 저장소의 AGENTS.md, 적용 경로의 추가 지침, [팀 컨벤션](https://github.com/won-payday/.github/blob/main/CONTRIBUTING.md), 최신 develop 및 기존 Issue/PR을 조회한다. 접근 불가 시 확인하지 못한 항목을 보고하고 임의의 양식으로 대체하지 않는다.
- Issue 생성·수정 전 [조직 Issue 템플릿](https://github.com/won-payday/.github/tree/main/.github/ISSUE_TEMPLATE)의 해당 YAML을 실제로 읽고 제목 말머리, 필수 항목, WBS 옵션, 라벨, 담당자를 반영한다. 마일스톤·Projects·Development 연결은 실제 설정을 확인하고 미지원 사항을 보고한다.
- PR 생성·수정 전 [조직 PR 템플릿](https://github.com/won-payday/.github/blob/main/pull_request_template.md)을 실제로 읽고 모든 공통 섹션과 해당 조건부 체크리스트를 채운다. 검증하지 않은 항목을 체크하지 않는다. 제목·브랜치·관련 Issue 번호를 대조한다. 다른 사람의 Issue/PR을 임의 수정하지 않는다.
- 기존 승인 범위, 브랜치/커밋/PR 컨벤션, 리뷰·CI 통과 후 병합 규칙을 그대로 적용한다. 최종 보고에 사용한 템플릿과 확인하지 못한 검증을 명시한다.
- 파일 지침 자동 로딩 여부와 무관하게 위 절차를 수행한다. GitHub API/CLI에서 자동으로 템플릿이 채워진다고 가정하지 않는다.

## 프로젝트

- 우리WON 페이데이: 모바일 웹에서 급여 입금, 첫 설정, AI 질문·배분, 고객 확정, 모의 실행, 금융 캘린더 및 히스토리 제공. 월급만 분석하며 비상금·소비 코칭 제외.
- Node 24, React 19.x, Vite, React Router, TanStack Query, axios, Recharts, ESLint, Prettier
- 폴더: `app/`(전역 설정) · `api/`(axios·API 함수) · `pages/`(화면) · `features/`(도메인별) · `components/`(공통 UI) · `hooks/` · `utils/` · `constants/`

## 명령

Node 24에서 npm ci를 사용한다. 승인된 의존성 변경 시에만 npm install로 lockfile을 갱신한다.

| 목적 | 명령 |
|---|---|
| 설치 | `npm ci` |
| 개발 서버 | `npm run dev` |
| 검사 | `npm run lint` |
| 빌드 | `npm run build` |
| 단위·컴포넌트 테스트 | `npm test` |
| E2E | `npm run test:e2e` |

작업을 마치기 전에 `npm run lint`, `npm test`, `npm run build`를 실행하고, 오류가 있으면 고친 뒤 끝냅니다.

## 반드시 지킬 것

1. **패키지를 설치하지 않습니다.** `npm install 패키지`를 실행하거나 `package.json` 의존성을 바꾸지 않습니다. 필요하면 이유와 함께 제안만 합니다.
2. **금액·배분·금융 효과을 화면에서 계산하지 않습니다.** 서버가 준 값을 표시만 합니다. 표시용 포맷(천 단위 쉼표, 원 단위, 날짜 형식)은 `utils/`의 함수를 씁니다.
3. **API 호출은 `api/`를 통해서만** 합니다. 컴포넌트에서 axios를 직접 부르지 않고, 서버 데이터는 TanStack Query 훅으로 가져옵니다.
4. **API 응답 형식 `{ success, data, error }`** 를 기준으로 처리합니다. 백엔드 API 명세(Swagger)에 없는 필드나 엔드포인트를 지어내지 않습니다. 필요하면 "백엔드 확인 필요"로 보고합니다.
5. **비밀값을 코드에 쓰지 않습니다.** 환경 변수는 `import.meta.env.VITE_*`로만 읽고, `.env.local`을 읽거나 내용을 출력하지 않습니다. 브라우저 코드에는 API 키를 두지 않습니다.
6. **토큰·개인정보를 `console.log`로 남기지 않습니다.** 디버깅용 로그는 작업 끝에 지웁니다.
7. **요청받은 범위만 수정합니다.** 관련 없는 파일의 포맷팅, 이름 변경, 구조 변경을 하지 않습니다.

## 인프라 연동

- 로컬 Vite는 `/api`를 localhost:8080으로 프록시한다. DEV에서는 대표 Gateway가 WAS로 라우팅하고 WEB Nginx는 정적 파일 및 SPA fallback만 담당한다.
- 브라우저 API 기본 경로는 동일 출처 `/api/v1`로 유지한다. WAS 주소·비밀값을 프론트 빌드에 포함하지 않는다.
- GitHub Actions는 lint/test/build/E2E, Jenkins는 develop 이미지 빌드·Push·digest 배포를 담당한다. Windows 로컬 E2E는 Vite를 별도 터미널에서 실행한다.
- Dockerfile, Jenkinsfile, Gateway, 배포 스크립트의 운영 계약을 임의 변경하지 않는다. 변경 필요 시 인프라 담당자와 협의한다.

## 코드 스타일

- 함수형 컴포넌트와 훅만 씁니다. 컴포넌트 파일 이름은 PascalCase(`AllocationCard.tsx`), 훅은 `use`로 시작합니다.
- 화면은 모바일 우선입니다. 기준 너비 360~430px에서 깨지지 않게 만듭니다.
- 로딩·에러·빈 데이터 상태를 항상 처리합니다.
- 버튼·입력에는 접근 가능한 이름(label, aria-label)을 붙입니다.
- 사용자에게 보이는 문구는 한국어로 씁니다. 금융 용어는 쉬운 말로 풀어 씁니다.

## Git

- 브랜치: `feat/#이슈번호-설명` (feat, fix, refactor, docs, chore, test, hotfix)
- 커밋·PR 제목: `type: 요약 (#이슈번호)` — type은 feat, fix, refactor, test, docs, style, chore, db
- 사람이 요청하지 않으면 commit, push, PR 생성을 하지 않습니다.

## 작업을 끝낼 때 보고할 것

1. 바꾼 파일 목록과 각 변경 이유 (한 줄씩)
2. lint·build 결과
3. 백엔드 확인이 필요한 API, 필요한 의존성 제안이 있으면 따로 표시
4. 화면이 바뀌었다면 확인할 경로(URL)
5. 확신이 없는 부분, 팀 확인이 필요한 부분
