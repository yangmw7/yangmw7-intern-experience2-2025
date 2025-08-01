# MCP API 서버

SQLite MCP 서버에 연결하여 HTTP 엔드포인트를 통해 기능을 제공하는 REST API 서버입니다. 사용자의 질문을 이해하고 적절한 데이터베이스 작업을 자동으로 선택하는 AI 기반 자연어 처리 기능이 포함되어 있습니다.

## 개요

이 API 서버는 HTTP 클라이언트와 MCP(Model Context Protocol) 서버 사이의 지능형 브리지 역할을 합니다. 사용자가 특정 API 엔드포인트를 알 필요 없이 자연어로 질문하면, AI가 어떤 데이터베이스 작업을 수행할지 결정합니다.

## 아키텍처

```
사용자 질문 → AI 처리 (OpenAI) → MCP 클라이언트 → MCP 서버 → SQLite 데이터베이스
```

API 서버는 OpenAI의 GPT 모델을 사용하여 사용자의 의도를 이해하고 적절한 MCP 도구를 자동으로 호출합니다.

## 최신 개선사항

✅ **OpenAI API Tools 지원**: 최신 OpenAI API의 `tools` 방식으로 업데이트 (기존 `functions` 방식에서 변경)  
✅ **향상된 한국어 지원**: UTF-8 인코딩 문제 해결로 한국어 질문 정상 처리  
✅ **Claude Desktop 스타일 응답**: 사용자 친화적인 형식으로 응답 개선  
✅ **개선된 디버깅**: 상세한 로깅으로 문제 진단 용이  

## 설치

```bash
npm install
```

## 구성

1. 환경 파일을 복사합니다:
   ```bash
   cp .env.example .env
   ```

2. `.env` 파일을 편집하고 OpenAI API 키를 추가합니다:
   ```
   OPENAI_API_KEY=your_openai_api_key_here
   ```

3. (선택사항) 다른 설정들을 구성합니다:
   ```
   PORT=3001
   MCP_SERVER_PATH=../build/index.js
   OPENAI_MODEL=gpt-4o-mini
   ```

## 빌드

```bash
npm run build
```

또는 크로스 플랫폼 빌드 스크립트를 사용합니다:
- Windows: `build.bat`
- Unix/Linux/macOS: `build.sh`

## 실행

1. 먼저 MCP 서버가 빌드되었는지 확인합니다:
   ```bash
   cd ../
   npm run build
   ```

2. API 서버를 시작합니다:
   ```bash
   npm run dev
   # 또는
   npm start  # 프로덕션용
   ```

3. 서버는 포트 3001(또는 PORT 환경변수)에서 시작됩니다

## API 엔드포인트

### 서버 관리

- **GET /health** - 상태 확인 및 연결 상태
- **POST /connect** - MCP 서버에 연결
  ```json
  {
    "serverPath": "../build/index.js"
  }
  ```
- **POST /disconnect** - MCP 서버에서 연결 해제

### AI 기반 엔드포인트 (신규!)

- **POST /chat** - 세션 관리를 포함한 자연어 채팅
  ```json
  {
    "question": "데이터베이스의 모든 사용자를 보여주세요",
    "sessionId": "user123"
  }
  ```

- **POST /ask** - 단일 질문 응답 (세션 없음)
  ```json
  {
    "question": "오늘 작성된 게시글이 몇 개인가요?"
  }
  ```

- **POST /chat/:sessionId/clear** - 세션의 대화 기록 삭제

### MCP 프로토콜 엔드포인트

- **GET /tools** - 사용 가능한 MCP 도구 목록
- **POST /tools/:toolName/call** - 특정 MCP 도구 호출
  ```json
  {
    "arguments": { "key": "value" }
  }
  ```
- **GET /resources** - 사용 가능한 MCP 리소스 목록
- **GET /resources/read?uri=<uri>** - 특정 리소스 읽기
- **POST /mcp/call** - 일반적인 MCP 도구 호출
  ```json
  {
    "tool": "tool-name",
    "arguments": { "key": "value" }
  }
  ```

### SQLite 전용 엔드포인트

- **POST /query** - SQL 쿼리 실행
  ```json
  {
    "sql": "SELECT * FROM users"
  }
  ```

- **GET /users** - 모든 사용자 목록
- **POST /users** - 새 사용자 생성
  ```json
  {
    "name": "홍길동",
    "email": "hong@example.com"
  }
  ```

- **GET /posts** - 모든 게시글 목록
- **POST /posts** - 새 게시글 생성
  ```json
  {
    "title": "게시글 제목",
    "content": "게시글 내용입니다...",
    "userId": 1
  }
  ```

## 사용 예제

### AI 기반 자연어 쿼리

```bash
# 사용자에 대해 질문하기
curl -X POST http://localhost:3001/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "데이터베이스의 모든 사용자를 보여주세요"}'

# 자연어로 사용자 생성하기
curl -X POST http://localhost:3001/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "이메일이 sarah@example.com인 Sarah Wilson이라는 새 사용자를 만들어주세요"}'

# 복잡한 쿼리
curl -X POST http://localhost:3001/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "각 사용자가 작성한 게시글 수는 몇 개인가요?"}'

# 세션 관리가 포함된 채팅
curl -X POST http://localhost:3001/chat \
  -H "Content-Type: application/json" \
  -d '{"question": "사용자들을 보여주세요", "sessionId": "session1"}'

curl -X POST http://localhost:3001/chat \
  -H "Content-Type: application/json" \
  -d '{"question": "이제 첫 번째 사용자를 위한 게시글을 만들어주세요", "sessionId": "session1"}'
```

#### PowerShell에서의 한국어 사용

PowerShell에서 한국어 질문을 사용할 때는 UTF-8 인코딩을 명시해야 합니다:

```powershell
# PowerShell에서 한국어 질문하기
$result = Invoke-RestMethod -Uri "http://localhost:3001/ask" -Method POST -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes('{"question": "모든 유저를 보여줘"}'))
Write-Host $result.response

# 또는 함수로 만들어서 사용
function Ask-MCP {
    param([string]$Question)
    $json = @{ question = $Question } | ConvertTo-Json -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $result = Invoke-RestMethod -Uri "http://localhost:3001/ask" -Method POST -ContentType "application/json; charset=utf-8" -Body $bytes
    return $result.response
}

# 사용 예시
Ask-MCP "모든 사용자를 보여주세요"
Ask-MCP "새 사용자를 만들어주세요. 이름은 김민수, 이메일은 kim.minsu@example.com입니다"
```

### 자연어 질문 예제

- "모든 사용자를 보여주세요"
- "이메일이 john@example.com인 John Doe라는 사용자를 만들어주세요"  
- "Alice가 작성한 게시글들은 무엇인가요?"
- "사용자가 몇 명인가요?"
- "가장 최근 게시글들을 보여주세요"
- "제목이 'Hello World'이고 내용이 'My first post'인 게시글을 사용자 ID 1을 위해 만들어주세요"
- "가장 많은 게시글을 작성한 사용자는 누구인가요?"
- "게시글을 작성하지 않은 사용자들을 보여주세요"

### 기존 API 호출

```bash
# MCP 서버에 연결
curl -X POST http://localhost:3001/connect \
  -H "Content-Type: application/json" \
  -d '{"serverPath": "../build/index.js"}'
```

### 사용자 생성

```bash
curl -X POST http://localhost:3001/users \
  -H "Content-Type: application/json" \
  -d '{"name": "김철수", "email": "kim@example.com"}'
```

### 사용자 목록 조회

```bash
curl http://localhost:3001/users
```

### 게시글 생성

```bash
curl -X POST http://localhost:3001/posts \
  -H "Content-Type: application/json" \
  -d '{"title": "첫 번째 게시글", "content": "안녕하세요!", "userId": 1}'
```

### 사용자 정의 SQL 실행

```bash
curl -X POST http://localhost:3001/query \
  -H "Content-Type: application/json" \
  -d '{"sql": "SELECT u.name, COUNT(p.id) as post_count FROM users u LEFT JOIN posts p ON u.id = p.user_id GROUP BY u.id, u.name"}'
```

## 개발

서버는 TypeScript를 사용하며 다음을 포함합니다:
- Express.js HTTP 서버
- 크로스 오리진 요청을 위한 CORS 지원
- 요청 로깅 미들웨어
- 우아한 종료 처리
- 오류 처리 및 검증

### 파일 구조

```
mcp-api-server/
├── src/
│   └── index.ts          # 메인 API 서버 코드
├── package.json          # 의존성 및 스크립트
├── tsconfig.json        # TypeScript 구성
├── build.sh             # Unix 빌드 스크립트
├── build.bat            # Windows 빌드 스크립트
└── README.md            # 이 파일
```

## 오류 처리

API 서버는 포괄적인 오류 처리를 포함합니다:
- MCP 서버 연결 오류
- 도구 호출 실패
- 잘못된 요청 매개변수
- 리소스를 찾을 수 없음 오류

모든 오류는 오류 세부 사항과 함께 JSON 응답을 반환합니다:

```json
{
  "error": "오류 설명",
  "details": "자세한 오류 메시지"
}
```

## 환경 변수

- `PORT` - 서버 포트 (기본값: 3001)

## 참고사항

- API 서버는 도구 호출을 하기 전에 MCP 서버에 연결해야 합니다
- MCP 서버 경로는 컴파일된 JavaScript 파일을 가리켜야 합니다
- `/health`와 `/connect`를 제외한 모든 엔드포인트는 서버가 연결되어 있어야 합니다
- 서버는 SIGINT/SIGTERM 신호에서 우아한 종료를 처리합니다
