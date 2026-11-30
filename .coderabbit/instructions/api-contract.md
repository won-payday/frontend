---
id: payday-frontend-api-contract
paths:
  - "src/api/**"
  - "src/hooks/**"
  - "src/features/**"
---

# API 연동
- /api/v1 동일 출처 경로와 공통 {success,data,error}, 승인된 API 타입/상태값을 검토한다.
- 미확정 API나 필드를 지어내지 않고 서버의 미확인 상태를 0/성공으로 바꾸지 않는다.
- 금융 승인·실행의 중복 요청과 부분 실패 처리, 재조회·캐시 무효화를 확인한다.
