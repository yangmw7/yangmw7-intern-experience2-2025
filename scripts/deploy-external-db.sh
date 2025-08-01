#!/bin/bash

set -e

echo "🐳 JobMap MCP 서버 배포 시작 (외부 MariaDB 연결)..."

# 색상 정의
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() { echo -e "${BLUE}ℹ️  $1${NC}"; }
log_success() { echo -e "${GREEN}✅ $1${NC}"; }
log_warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }
log_error() { echo -e "${RED}❌ $1${NC}"; }

# 환경 변수 확인
if [ ! -f .env ]; then
    log_error ".env 파일이 없습니다."
    exit 1
fi

source .env

# 필수 환경 변수 확인
REQUIRED_VARS=("OPENAI_API_KEY" "DB_HOST" "DB_PORT" "DB_USER" "DB_PASSWORD" "DB_NAME")
for var in "${REQUIRED_VARS[@]}"; do
    if [ -z "${!var}" ]; then
        log_error "환경 변수 $var가 설정되지 않았습니다."
        exit 1
    fi
done

# OpenAI API 키 확인
if [ "$OPENAI_API_KEY" = "" ]; then
    log_error "OpenAI API 키를 .env 파일에 실제 키로 설정해주세요."
    exit 1
fi

log_info "환경 변수 확인 완료"
log_info "📡 외부 MariaDB: $DB_HOST:$DB_PORT"
log_info "🗃️ 데이터베이스: $DB_NAME"
log_info "👤 사용자: $DB_USER"

# Docker 확인
if ! command -v docker &> /dev/null; then
    log_error "Docker가 설치되지 않았습니다."
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    log_error "Docker Compose가 설치되지 않았습니다."
    exit 1
fi

# 외부 DB 연결 테스트
log_info "외부 MariaDB 연결 테스트 중..."
if ! ./scripts/test-external-db.sh; then
    log_warning "외부 MariaDB 연결 테스트를 건너뜁니다. 배포 중 연결을 확인합니다."
fi

# 배포 프로필 설정
PROFILES=""
case "$1" in
    "--with-nginx")
        PROFILES="--profile with-nginx"
        log_info "Nginx 프록시와 함께 배포합니다."
        ;;
    "--with-backup")
        PROFILES="--profile backup"
        log_info "자동 백업과 함께 배포합니다."
        ;;
    "--full")
        PROFILES="--profile with-nginx --profile backup"
        log_info "모든 서비스와 함께 배포합니다."
        ;;
    "")
        log_info "기본 서비스만 배포합니다 (API + MCP, 외부 DB 연결)."
        ;;
    *)
        echo "사용법: $0 [--with-nginx|--with-backup|--full]"
        exit 1
        ;;
esac

# 필요한 디렉토리 생성
log_info "디렉토리 구조 확인 중..."
mkdir -p {backups,logs,nginx/ssl}

# 기존 컨테이너 정리
log_info "기존 컨테이너 정리 중..."
docker-compose down 2>/dev/null || true

# 이미지 빌드
log_info "Docker 이미지 빌드 중..."
docker-compose build --no-cache

# 컨테이너 시작
log_info "컨테이너 시작 중..."
docker-compose up -d $PROFILES

# MCP 서버 시작 대기
log_info "MCP 서버 시작 대기 중..."
sleep 45

# 헬스체크
log_info "서비스 상태 확인 중..."

# MCP 서버 헬스체크
if docker-compose ps jobmap-mcp | grep -q "Up"; then
    log_success "MCP 서버 정상 동작!"
else
    log_error "MCP 서버 시작 실패"
    docker-compose logs jobmap-mcp
    exit 1
fi

# API 서버 헬스체크
sleep 20
if curl -f http://localhost:${API_PORT:-3001}/health > /dev/null 2>&1; then
    log_success "API 서버 정상 동작!"
else
    log_error "API 서버 헬스체크 실패"
    docker-compose logs jobmap-api
    exit 1
fi

log_success "배포 완료!"
echo ""
echo "🌐 서비스 접속 정보:"
echo "   API 서버: http://localhost:${API_PORT:-3001}"

if [[ "$PROFILES" == *"with-nginx"* ]]; then
    echo "   웹 서버: http://localhost:${HTTP_PORT:-80}"
fi

echo ""
echo "🗄️ 외부 데이터베이스 정보:"
echo "   Host: $DB_HOST:$DB_PORT"
echo "   Database: $DB_NAME"
echo "   User: $DB_USER"
echo ""
echo "📊 유용한 명령어:"
echo "   로그 확인: ./scripts/logs.sh"
echo "   DB 테스트: ./scripts/test-external-db.sh"
echo "   서비스 중지: ./scripts/stop.sh"
echo "   상태 확인: docker-compose ps"
