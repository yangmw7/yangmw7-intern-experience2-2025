# Claude Desktop 설정 예제

## 경로
Windows: `%APPDATA%\Claude\claude_desktop_config.json`
macOS/Linux: `~/.config/claude/claude_desktop_config.json`

## 설정 내용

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

## 사용 방법

1. Claude Desktop 앱을 설치합니다.
2. 위 설정을 적절한 경로에 `claude_desktop_config.json` 파일로 저장합니다.
3. Claude Desktop을 재시작합니다.
4. MCP 서버가 활성화되면 다음과 같이 사용할 수 있습니다:

### 예제 프롬프트

**데이터베이스 스키마 확인:**
"데이터베이스 스키마를 보여주세요."

**사용자 생성:**
"새 사용자를 생성해주세요. 이름은 '김철수', 이메일은 'kim@example.com'입니다."

**데이터 조회:**
"모든 사용자와 그들의 게시물을 조회해주세요."

**SQL 쿼리 실행:**
"users 테이블에서 이메일에 'example.com'이 포함된 사용자들을 조회해주세요."

**게시물 생성:**
"사용자 ID 1번으로 새 게시물을 만들어주세요. 제목은 '안녕하세요', 내용은 '첫 번째 게시물입니다'로 해주세요."
