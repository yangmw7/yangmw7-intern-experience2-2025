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
