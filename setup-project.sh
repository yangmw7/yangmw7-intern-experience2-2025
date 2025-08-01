# 📁 프로젝트 구조 생성 및 파일 설정

# 1️⃣ 필요한 디렉토리 생성
mkdir -p scripts
mkdir -p mcp-server
mkdir -p nginx/ssl
mkdir -p backups
mkdir -p logs
mkdir -p database/config
mkdir -p database/init

echo "📁 디렉토리 구조 생성 완료!"

# 2️⃣ scripts/deploy-external-db.sh 생성
cat > scripts/deploy-external-db.sh << 'EOF'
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
EOF

# 3️⃣ scripts/test-external-db.sh 생성
cat > scripts/test-external-db.sh << 'EOF'
#!/bin/bash
# 외부 MariaDB 연결 테스트

echo "🧪 외부 MariaDB 연결 테스트"
echo "=========================="

source .env

echo "🔍 연결 정보:"
echo "   Host: $DB_HOST"
echo "   Port: $DB_PORT"
echo "   Database: $DB_NAME"
echo "   User: $DB_USER"
echo ""

# 1. 기본 연결 테스트
echo "1️⃣ 기본 연결 테스트..."
if command -v mysql >/dev/null 2>&1; then
    if mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" -e "SELECT 1 as test" 2>/dev/null; then
        echo "✅ 기본 연결 성공"
    else
        echo "❌ 기본 연결 실패"
        echo "🔧 다음 사항을 확인하세요:"
        echo "   - DB 서버가 실행 중인지 확인"
        echo "   - 네트워크 연결 확인"
        echo "   - 방화벽 설정 확인"
        echo "   - 사용자 권한 확인"
        exit 1
    fi

    # 2. 데이터베이스 접근 테스트
    echo ""
    echo "2️⃣ 데이터베이스 접근 테스트..."
    if mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" -D "$DB_NAME" -e "SELECT DATABASE() as current_db" 2>/dev/null; then
        echo "✅ 데이터베이스 접근 성공"
    else
        echo "❌ 데이터베이스 접근 실패"
        echo "🔧 데이터베이스 '$DB_NAME'가 존재하는지 확인하세요"
        exit 1
    fi

    # 3. JobMapRaws 테이블 확인
    echo ""
    echo "3️⃣ JobMapRaws 테이블 확인..."
    if mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" -D "$DB_NAME" -e "DESCRIBE JobMapRaws" >/dev/null 2>&1; then
        echo "✅ JobMapRaws 테이블 존재"

        # 데이터 개수 확인
        echo ""
        echo "📊 데이터 현황:"
        mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASSWORD" -D "$DB_NAME" -e "
        SELECT
            COUNT(*) as 'Total Records',
            COUNT(DISTINCT Category) as 'Categories',
            COUNT(DISTINCT \`Group\`) as 'Groups'
        FROM JobMapRaws
        " 2>/dev/null
    else
        echo "❌ JobMapRaws 테이블이 존재하지 않습니다"
        echo "🔧 테이블을 생성하거나 데이터를 확인하세요"
    fi
else
    echo "⚠️ mysql 클라이언트가 설치되지 않았습니다."
    echo "🔧 Docker 컨테이너에서 연결 테스트를 진행합니다."
fi

echo ""
echo "🎉 외부 MariaDB 연결 테스트 완료!"
EOF

# 4️⃣ scripts/logs.sh 생성
cat > scripts/logs.sh << 'EOF'
#!/bin/bash

case "$1" in
    "api"|"API")
        echo "📋 API 서버 로그:"
        docker-compose logs -f jobmap-api
        ;;
    "mcp"|"MCP")
        echo "📋 MCP 서버 로그:"
        docker-compose logs -f jobmap-mcp
        ;;
    "nginx"|"NGINX")
        echo "📋 Nginx 로그:"
        docker-compose logs -f nginx
        ;;
    "all"|"")
        echo "📋 전체 로그:"
        docker-compose logs -f
        ;;
    *)
        echo "사용법: $0 [api|mcp|nginx|all]"
        echo "예시: $0 api"
        ;;
esac
EOF

# 5️⃣ scripts/stop.sh 생성
cat > scripts/stop.sh << 'EOF'
#!/bin/bash

echo "🛑 JobMap MCP 서버 정지 중..."

# 모든 프로필의 서비스 정지
docker-compose --profile with-nginx --profile backup down

echo "✅ 서버가 정지되었습니다."
EOF

# 6️⃣ mcp-server/wait-for-external-db.sh 생성
cat > mcp-server/wait-for-external-db.sh << 'EOF'
#!/bin/sh
# 외부 데이터베이스 연결 대기 스크립트

set -e

host="$DB_HOST"
port="$DB_PORT"
user="$DB_USER"
password="$DB_PASSWORD"
database="$DB_NAME"

echo "🔍 외부 MariaDB 서버 연결 시도 중..."
echo "   Host: $host:$port"
echo "   Database: $database"
echo "   User: $user"

# 최대 300초(5분) 대기
timeout=300
elapsed=0

until mysql -h"$host" -P"$port" -u"$user" -p"$password" -D"$database" -e "SELECT 1" >/dev/null 2>&1; do
  if [ $elapsed -ge $timeout ]; then
    echo "❌ 데이터베이스 연결 시간 초과 (${timeout}초)"
    echo "🔧 연결 정보를 다시 확인하세요:"
    echo "   - 호스트: $host"
    echo "   - 포트: $port"
    echo "   - 데이터베이스: $database"
    echo "   - 사용자: $user"
    echo "   - 방화벽 설정 확인"
    echo "   - 네트워크 연결 확인"
    exit 1
  fi

  echo "🔄 외부 MariaDB 연결 대기 중... ($elapsed/${timeout}초)"
  sleep 5
  elapsed=$((elapsed + 5))
done

echo "✅ 외부 MariaDB 연결 성공!"

# 전달받은 명령어 실행
exec "$@"
EOF

# 7️⃣ .env 파일 업데이트
cat > .env << 'EOF'
# OpenAI 설정
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4o-mini

# 포트 설정
API_PORT=3001
HTTP_PORT=80
HTTPS_PORT=443

# 외부 MariaDB 서버 설정
DB_HOST=10.152.255.4
DB_PORT=13306
DB_USER=jobmap-viewer
DB_PASSWORD=vkfqhcoxkdtndbr!@12
DB_NAME=fire

# 환경 설정
NODE_ENV=production
EOF

# 8️⃣ 실행 권한 부여
chmod +x scripts/*.sh
chmod +x mcp-server/*.sh

echo ""
echo "✅ 모든 파일이 생성되었습니다!"
echo ""
echo "📁 생성된 구조:"
echo "├── scripts/"
echo "│   ├── deploy-external-db.sh"
echo "│   ├── test-external-db.sh"
echo "│   ├── logs.sh"
echo "│   └── stop.sh"
echo "├── mcp-server/"
echo "│   └── wait-for-external-db.sh"
echo "├── nginx/"
echo "│   └── ssl/"
echo "├── backups/"
echo "├── logs/"
echo "└── .env"
echo ""
echo "🚀 이제 배포할 수 있습니다:"
echo "   ./scripts/deploy-external-db.sh"