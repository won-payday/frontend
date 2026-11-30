import { setupServer } from 'msw/node';
// 테스트별 가상 핸들러를 등록한다. 실제 금융 API와 분리한다.
export const server = setupServer();
