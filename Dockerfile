# 🐳 루트 Dockerfile (API 서버용 - MariaDB 지원)
FROM node:18-alpine

# 작업 디렉토리 설정
WORKDIR /app

# 시스템 의존성 설치 (MariaDB 클라이언트 + 도구들)
RUN apk add --no-cache \
    mysql-client \
    curl \
    wget \
    bash

# 패키지 파일들 복사
COPY package*.json ./

# 의존성 설치 (MariaDB 드라이버 포함)
RUN npm ci --only=production

# 소스 코드 복사
COPY . .

# TypeScript 빌드 (필요한 경우)
RUN npm run build 2>/dev/null || echo "No build script found"

# 로그 디렉토리 생성
RUN mkdir -p /app/logs

# 포트 설정
EXPOSE 3001

# 환경 변수 설정
ENV NODE_ENV=production
ENV PORT=3001

# 헬스체크 추가 (MariaDB 연결 포함)
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

# 사용자 권한 설정 (보안)
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    chown -R nodejs:nodejs /app

USER nodejs

# API 서버 시작
CMD ["node", "server.js"]