FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV VITE_API_BASE_URL=/api/v1
ARG VITE_ALLOW_HTTP_DEV_AUTH=false
ENV VITE_ALLOW_HTTP_DEV_AUTH=$VITE_ALLOW_HTTP_DEV_AUTH
# 비밀값이 아닌 빌드 플래그. 승인된 DEV Pipeline에서만 명시적으로 true를 전달한다.
ARG VITE_ADMIN_CONSOLE_ENABLED=false
ARG VITE_ADMIN_SSE_ENABLED=false
ENV VITE_ADMIN_CONSOLE_ENABLED=$VITE_ADMIN_CONSOLE_ENABLED
ENV VITE_ADMIN_SSE_ENABLED=$VITE_ADMIN_SSE_ENABLED
RUN case "$VITE_ADMIN_CONSOLE_ENABLED:$VITE_ADMIN_SSE_ENABLED" in \
      false:false|true:false|true:true) ;; \
      *) echo 'Invalid admin build flags (SSE requires admin console)' >&2; exit 1 ;; \
    esac
# 배포 플래그가 기본 OFF 회귀의 테스트 전제를 바꾸지 않도록 테스트만 격리한다.
# SSE ON 단위/컴포넌트 케이스는 각 테스트가 vi.stubEnv로 명시한다.
RUN npm run lint && VITE_ADMIN_CONSOLE_ENABLED=false VITE_ADMIN_SSE_ENABLED=false npm test -- --pool=threads && npm run build

FROM nginx:1.30.8-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 80
