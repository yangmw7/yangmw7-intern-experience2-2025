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
