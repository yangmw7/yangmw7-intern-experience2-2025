# Cluad MCP 서비스 테스트

## 도커 빌드
```bash
docker build -t fire/mcp-test:latest .
```

# SQLite MCP Server

SQLite를 사용하는 Model Context Protocol (MCP) 서버입니다. 데이터베이스 스키마 조회, SQL 쿼리 실행, 사용자 및 게시물 관리 기능을 제공합니다.

이 서버는 두 가지 방식으로 사용할 수 있습니다:
1. **직접 MCP 클라이언트 연결** (Claude Desktop 등)
2. **HTTP API 서버를 통한 접근** (mcp-api-server 사용)

## 📊 시스템 구조 및 문서

- **[시스템 아키텍처 다이어그램](./architecture-diagram.md)** - 전체 시스템 구조와 통신 흐름을 시각적으로 확인
- **[프로젝트 구조 개요](./project-overview.md)** - 디렉토리 구조와 실행 흐름 상세 설명
- **[API 서버 상세 문서](./mcp-api-server/README.md)** - HTTP API 사용법과 예제

## 기능

### Resources
- **Database Schema** (`sqlite://schema`): SQLite 데이터베이스의 스키마 정보를 제공합니다.

### Tools
- **query**: SELECT SQL 쿼리를 실행합니다.
- **create-user**: 새 사용자를 생성합니다.
- **list-users**: 모든 사용자를 조회합니다.
- **create-post**: 새 게시물을 생성합니다.
- **list-posts**: 모든 게시물을 사용자 정보와 함께 조회합니다.

## 설치 및 실행

### 의존성 설치
```bash
npm install
```

### 방법 1: MCP 서버 직접 실행

1. 빌드:
```bash
npm run build
```

2. 개발 모드 실행:
```bash
npm run dev
```

### 방법 2: HTTP API 서버를 통한 실행 (권장)

1. MCP 서버 빌드:
```bash
npm run build
```

2. API 서버로 이동하여 실행:
```bash
cd mcp-api-server
npm install
npm run dev
```

이 방법을 사용하면 HTTP API를 통해 MCP 기능을 사용할 수 있으며, OpenAI와 통합된 자연어 처리 기능도 함께 제공됩니다.

### Docker 실행

1. Docker 이미지 빌드:
```bash
docker build -t sqlite-mcp-server .
```

2. Docker 컨테이너 실행:
```bash
docker run -v ./data:/app/data sqlite-mcp-server
```

또는 Docker Compose 사용:
```bash
docker-compose up -d
```

**참고**: Docker 실행은 MCP 서버만 직접 실행하는 방식입니다. HTTP API 기능을 사용하려면 로컬 설치를 권장합니다.

## 두 가지 사용 방식 비교

| 특징 | MCP 서버 직접 연결 | HTTP API 서버 사용 |
|------|-------------------|-------------------|
| **설정 복잡도** | 중간 (Claude Desktop 설정 필요) | 쉬움 (HTTP 호출만) |
| **자연어 처리** | ❌ | ✅ OpenAI 통합 |
| **웹 개발 친화성** | ❌ | ✅ REST API |
| **실시간 상호작용** | ✅ Claude와 직접 대화 | ✅ HTTP 클라이언트 |
| **추가 설정** | Claude Desktop 필요 | OpenAI API 키 필요 |

**권장사항**: 웹 개발이나 자동화 목적이라면 **HTTP API 서버 사용**을, Claude Desktop에서 직접 사용하려면 **MCP 서버 직접 연결**을 추천합니다.

## 사용법

### 방법 1: Claude Desktop 직접 연결

MCP 클라이언트에서 다음과 같이 설정할 수 있습니다:

`~/.config/claude/claude_desktop_config.json` (macOS/Linux) 또는 
`%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "sqlite-explorer": {
      "command": "node",
      "args": ["E:\\web\\mcp-server\\build\\index.js"]
    }
  }
}
```

### 방법 2: HTTP API를 통한 사용 (권장)

mcp-api-server를 실행한 후 HTTP 엔드포인트를 통해 사용:

#### 서버 연결 확인
```bash
curl http://localhost:3001/health
```

### 서버 연결
```bash
Invoke-RestMethod -Uri "http://localhost:3001/connect" -Method POST -ContentType "application/json" -Body '{"serverPath": "../build/index.js"}'
```

#### 자연어 질문 (AI 기능)
```bash
curl -X POST http://localhost:3001/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "모든 사용자를 보여주세요"}'
```

#### 직접 API 호출
```bash
# 사용자 목록 조회
curl http://localhost:3001/users

# 사용자 생성
curl -X POST http://localhost:3001/users \
  -H "Content-Type: application/json" \
  -d '{"name": "김철수", "email": "kim@example.com"}'

# SQL 쿼리 실행
curl -X POST http://localhost:3001/query \
  -H "Content-Type: application/json" \
  -d '{"sql": "SELECT * FROM users"}'
```

상세한 API 사용법은 **[mcp-api-server/README.md](./mcp-api-server/README.md)**를 참조하세요.

## 📋 시스템 구조 이해하기

전체 시스템의 구조와 통신 흐름을 이해하려면 다음 문서들을 참조하세요:

- **[🏗️ 시스템 아키텍처 다이어그램](./architecture-diagram.md)** - Mermaid 다이어그램으로 시각화된 전체 구조
- **[📁 프로젝트 구조 개요](./project-overview.md)** - 디렉토리 구조와 런타임 프로세스 흐름

## 데이터베이스 구조

### users 테이블
- `id`: 자동 증가 기본키
- `name`: 사용자 이름
- `email`: 이메일 주소 (고유)
- `created_at`: 생성 시간

### posts 테이블
- `id`: 자동 증가 기본키
- `title`: 게시물 제목
- `content`: 게시물 내용
- `user_id`: 사용자 ID (외래키)
- `created_at`: 생성 시간

## 개발

### 전체 프로젝트 구조
```
mcp-server/
├── 📄 architecture-diagram.md    # 시스템 아키텍처 다이어그램
├── 📄 project-overview.md        # 프로젝트 구조 개요
├── src/
│   └── index.ts          # MCP 서버 메인 파일
├── build/                # 빌드된 MCP 서버 파일들
│   └── index.js          # 컴파일된 MCP 서버 (API 서버가 참조)
├── data/                 # SQLite 데이터베이스 파일
│   └── app.db
├── mcp-api-server/       # HTTP API 서버
│   ├── src/
│   │   └── index.ts      # API 서버 메인 파일
│   ├── build/            # 빌드된 API 서버 파일들
│   ├── package.json
│   └── README.md         # API 서버 상세 문서
├── package.json
├── tsconfig.json
├── Dockerfile
└── docker-compose.yml
```

**구조 상세 설명**: [📁 프로젝트 구조 개요](./project-overview.md) 참조

### 개발 워크플로우

1. **MCP 서버 개발/수정 시**:
```bash
# MCP 서버 빌드
npm run build

# API 서버 재시작 (새로운 MCP 서버 반영)
cd mcp-api-server
npm run dev
```

2. **API 서버 개발/수정 시**:
```bash
cd mcp-api-server
npm run dev
```

### 타입스크립트 빌드
```bash
# MCP 서버 빌드
npm run build

# API 서버 빌드
cd mcp-api-server
npm run build
```

## 보안 고려사항

- SQL 인젝션 방지를 위해 prepared statements 사용
- SELECT 쿼리만 허용 (INSERT, UPDATE, DELETE 등은 전용 도구 사용)
- 데이터베이스 파일 권한 관리

## 라이선스

MIT License
