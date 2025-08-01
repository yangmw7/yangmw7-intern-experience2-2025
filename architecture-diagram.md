# MCP Server Architecture Diagram

## 전체 시스템 구조 및 통신 흐름

```mermaid
graph TB
    subgraph "클라이언트 계층"
        WEB[Web Browser/Client]
        CURL[cURL/PowerShell]
        POSTMAN[Postman/HTTP Client]
    end

    subgraph "HTTP API 계층"
        API[mcp-api-server<br/>:3001<br/>Express.js + OpenAI]
    end

    subgraph "MCP 프로토콜 계층"
        MCP[MCP Server<br/>SQLite MCP Server<br/>stdio transport]
    end

    subgraph "데이터 계층"
        DB[(SQLite Database<br/>./data/app.db<br/>- users<br/>- posts)]
    end

    subgraph "선택적 연결"
        CLAUDE[Claude Desktop]
    end

    %% HTTP 통신
    WEB -->|HTTP REST API| API
    CURL -->|HTTP REST API| API
    POSTMAN -->|HTTP REST API| API

    %% MCP 프로토콜 통신
    API -->|stdio transport<br/>MCP protocol| MCP
    CLAUDE -.->|직접 MCP 연결<br/>stdio transport| MCP

    %% 데이터베이스 접근
    MCP -->|SQLite queries<br/>embedded library| DB

    %% OpenAI 통합
    API -->|Natural Language<br/>Processing| OPENAI[OpenAI API<br/>GPT-4o-mini]

    %% 스타일링
    classDef client fill:#e1f5fe
    classDef api fill:#f3e5f5
    classDef mcp fill:#e8f5e8
    classDef data fill:#fff3e0
    classDef optional fill:#f5f5f5,stroke-dasharray: 5 5

    class WEB,CURL,POSTMAN client
    class API api
    class MCP mcp
    class DB data
    class CLAUDE optional
```

## 통신 흐름 상세 설명

### 1. HTTP API 방식 (권장)
```
[Client] --HTTP--> [mcp-api-server] --stdio--> [MCP Server] --embedded--> [SQLite]
```

**단계별 처리:**
1. **클라이언트 요청**: HTTP POST `/ask` 또는 `/users` 등
2. **API 서버 처리**: Express.js가 요청 수신
3. **자연어 처리**: OpenAI API로 의도 파악 (선택적)
4. **MCP 프로토콜**: stdio transport로 MCP 서버와 통신
5. **데이터베이스**: SQLite 라이브러리로 직접 쿼리
6. **응답 반환**: JSON 형태로 클라이언트에 응답

### 2. 직접 MCP 연결 방식
```
[Claude Desktop] --stdio--> [MCP Server] --embedded--> [SQLite]
```

**특징:**
- Claude Desktop 설정 파일에서 직접 MCP 서버 경로 지정
- HTTP API 서버 불필요
- 자연어 처리는 Claude 자체에서 처리

## 주요 컴포넌트 역할

### mcp-api-server
- **포트**: 3001
- **역할**: HTTP ↔ MCP 프로토콜 브리지
- **기능**: REST API, 자연어 처리, 세션 관리
- **의존성**: Express.js, OpenAI SDK, MCP SDK

### MCP Server
- **역할**: MCP 프로토콜 구현체
- **기능**: Tools, Resources, 데이터베이스 작업
- **통신**: stdio transport
- **의존성**: SQLite3, MCP SDK

### SQLite Database
- **파일**: `./data/app.db`
- **특징**: 임베디드, 서버리스
- **스키마**: users, posts 테이블

## 데이터 흐름 예시

### 자연어 쿼리 흐름
```
"모든 사용자를 보여주세요"
    ↓ HTTP POST /ask
[mcp-api-server]
    ↓ OpenAI API 호출
"list-users 도구 사용"
    ↓ MCP tool call
[MCP Server]
    ↓ SQL: SELECT * FROM users
[SQLite]
    ↓ 결과 반환
[mcp-api-server]
    ↓ JSON 응답
"사용자 목록: [...]"
```

### 직접 API 호출 흐름
```
POST /users {name, email}
    ↓ HTTP
[mcp-api-server]
    ↓ MCP create-user 호출
[MCP Server]
    ↓ SQL: INSERT INTO users
[SQLite]
    ↓ 성공 응답
[mcp-api-server]
    ↓ JSON 응답
{"message": "사용자 생성 완료"}
```
