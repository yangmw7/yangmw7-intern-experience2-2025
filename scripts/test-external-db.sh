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
