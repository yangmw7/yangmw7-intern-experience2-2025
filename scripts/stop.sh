#!/bin/bash

echo "🛑 JobMap MCP 서버 정지 중..."

# 모든 프로필의 서비스 정지
docker-compose --profile with-nginx --profile backup down

echo "✅ 서버가 정지되었습니다."
