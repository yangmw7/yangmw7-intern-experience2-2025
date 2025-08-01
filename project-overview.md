# MCP Server 프로젝트 구조 및 실행 흐름

## 📁 프로젝트 디렉토리 구조
```
mcp-server/
├── 📄 architecture-diagram.md    # 시스템 구조 다이어그램 (방금 생성)
├── 📁 src/
│   └── 📄 index.ts              # MCP 서버 메인 소스
├── 📁 build/                    # 컴파일된 파일들
│   ├── 📄 index.js             # 컴파일된 MCP 서버 (중요!)
│   └── 📄 index.d.ts
├── 📁 data/
│   └── 🗄️ app.db               # SQLite 데이터베이스 파일
├── 📁 mcp-api-server/           # HTTP API 서버
│   ├── 📁 src/
│   │   └── 📄 index.ts         # API 서버 메인 소스
│   ├── 📁 build/
│   │   └── 📄 index.js         # 컴파일된 API 서버
│   ├── 📄 package.json
│   └── 📄 .env                 # OpenAI API 키 등 환경변수
├── 📄 package.json
├── 📄 tsconfig.json
├── 🐳 Dockerfile
└── 🐳 docker-compose.yml
```

## 🚀 실행 순서 및 프로세스 흐름

### 1단계: MCP 서버 빌드
```bash
cd e:\web\mcp-server
npm run build  # src/index.ts → build/index.js
```

### 2단계: API 서버 실행
```bash
cd mcp-api-server
npm run dev    # API 서버 시작 + MCP 서버를 자식 프로세스로 실행
```

## 🔄 런타임 프로세스 구조

```
🖥️  운영체제 (Windows)
├── 📦 Node.js Process (mcp-api-server)
│   ├── 🌐 Express HTTP Server (:3001)
│   ├── 🤖 OpenAI Client
│   └── 📡 MCP Client (stdio transport)
│       │
│       └── 🔗 connects to ↓
│
└── 👶 Child Process (MCP Server)
    ├── 📡 MCP Server (stdio transport)
    ├── 📚 SQLite3 Library
    └── 📁 File Access (./data/app.db)
```

## 🌐 클라이언트 연결 방식

### 방식 1: HTTP API (권장) 
```
[웹 브라우저/cURL] 
    ↓ HTTP (port 3001)
[mcp-api-server] 
    ↓ stdio transport
[MCP Server (자식 프로세스)]
    ↓ SQLite library
[app.db 파일]
```

### 방식 2: 직접 MCP 연결
```
[Claude Desktop]
    ↓ stdio transport
[MCP Server (독립 프로세스)]
    ↓ SQLite library  
[app.db 파일]
```

## 💡 핵심 포인트

1. **SQLite는 서버가 아님**: 파일 기반 임베디드 데이터베이스
2. **Docker는 선택사항**: 로컬 Node.js만으로 완전 동작
3. **mcp-api-server가 핵심**: HTTP ↔ MCP 프로토콜 브리지 역할
4. **자동 연결**: API 서버 시작 시 MCP 서버 자동 실행
5. **OpenAI 통합**: 자연어 질문을 MCP 명령으로 자동 변환
