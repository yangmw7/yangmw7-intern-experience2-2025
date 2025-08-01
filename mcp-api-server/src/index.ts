import express from "express";
import cors from "cors";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { z } from "zod";
import * as path from "path";
import { fileURLToPath } from 'url';
import OpenAI from "openai";
import dotenv from "dotenv";


// 환경 변수 로드
dotenv.config();

// ES6 모듈에서 __dirname 사용하기 위한 설정
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface MCPTool {
  name: string;
  description?: string;
  inputSchema: any;
}

interface MCPResource {
  uri: string;
  name?: string;
  description?: string;
  mimeType?: string;
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface QuestionProcessingResult {
  intent: string;
  toolName?: string;
  arguments?: any;
  needsMoreInfo?: boolean;
  response?: string;
}

class MCPAPIServer {
  private app: express.Application;
  private mcpClient: Client;
  private transport: StdioClientTransport | null = null;
  private tools: MCPTool[] = [];
  private resources: MCPResource[] = [];
  private isConnected: boolean = false;
  private openai: OpenAI | null = null;
  private conversationHistory: Map<string, ChatMessage[]> = new Map();

  constructor() {
    this.app = express();
    this.mcpClient = new Client({
      name: "mcp-api-server",
      version: "2.0.0"
    });

    // OpenAI API 키가 사용 가능한 경우 OpenAI 초기화
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });
    }

    this.setupMiddleware();
    this.setupRoutes();
    console.log("Connecting to server...");
    this.connectToServer().then(res => {
      console.log("Connecting to server...");
      console.log(res);
    })
  }

  /**
   * connectToServer
   * @private
   */
  private async connectToServer() {
    try {
      const serverPath = '../build/index.js'
      console.log('serverPath',serverPath);

      const result = await this.connectToMCPServer(serverPath);
      console.log('connectToServer',result)
    } catch (error) {
      console.error('연결 오류:', error);
    }
  }


  private setupMiddleware() {
    this.app.use(cors());
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // 정적 파일 제공 (public 폴더) - 상위 폴더의 public 디렉토리
    this.app.use(express.static(path.join(__dirname, '../../public')));

    // 요청 로깅 미들웨어
    this.app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
      if (req.body && Object.keys(req.body).length > 0) {
        console.log('요청 본문:', JSON.stringify(req.body, null, 2));
      }
      next();
    });
  }

  private setupRoutes() {
    // 루트 경로에서 index.html 제공
    this.app.get('/', (req, res) => {
      res.sendFile(path.join(__dirname, '../../public/index.html'));
    });

    // 상태 확인 엔드포인트
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'ok',
        connected: this.isConnected,
        timestamp: new Date().toISOString(),
        availableTools: this.tools.length
      });
    });

    // MCP 서버에 연결
    this.app.post('/connect', async (req, res) => {
      try {
        //const { serverPath } = req.body;

        const serverPath = 'C:/Users/EXT_DNI_Interns3/Downloads/claudeMcpTest-main/claudeMcpTest-main/build/index.js'

        if (!serverPath) {
          return res.status(400).json({ error: 'serverPath가 필요합니다' });
        }

        await this.connectToMCPServer(serverPath);
        res.json({
          message: 'Enhanced JobMap MCP 서버에 성공적으로 연결되었습니다',
          tools: this.tools.map(t => ({ name: t.name, description: t.description })),
          resources: this.resources.map(r => ({ uri: r.uri, name: r.name, description: r.description })),
          serverVersion: "2.0.0"
        });
      } catch (error) {
        console.error('연결 오류:', error);
        res.status(500).json({
          error: 'Enhanced JobMap MCP 서버 연결에 실패했습니다',
          details: error instanceof Error ? error.message : String(error)
        });
      }
    });





    this.app.get('/connect-to-server', async (req, res) => {
      try {
        //const { serverPath } = req.body;

        const serverPath = '../build/index.js'
        console.log('serverPath',serverPath);

        if (!serverPath) {
          return res.status(400).json({ error: 'serverPath가 필요합니다' });
        }

        await this.connectToMCPServer(serverPath);
        res.json({
          message: 'Enhanced JobMap MCP 서버에 성공적으로 연결되었습니다',
          tools: this.tools.map(t => ({ name: t.name, description: t.description })),
          resources: this.resources.map(r => ({ uri: r.uri, name: r.name, description: r.description })),
          serverVersion: "2.0.0"
        });
      } catch (error) {
        console.error('연결 오류:', error);
        res.status(500).json({
          error: 'Enhanced JobMap MCP 서버 연결에 실패했습니다',
          details: error instanceof Error ? error.message : String(error)
        });
      }
    });

    // AI 기반 질문 응답 엔드포인트
    this.app.post('/chat', async (req, res) => {
      try {
        if (!this.isConnected) {
          return res.status(400).json({ error: 'MCP 서버에 연결되지 않았습니다' });
        }

        if (!this.openai) {
          return res.status(400).json({ error: 'OpenAI API 키가 구성되지 않았습니다' });
        }

        const { question, sessionId = 'default' } = req.body;

        if (!question) {
          return res.status(400).json({ error: '질문이 필요합니다' });
        }

        console.log(`세션 ${sessionId}에서 질문 처리 중: ${question}`);

        const result = await this.processNaturalLanguageQuestion(question, sessionId);
        res.json(result);
      } catch (error) {
        console.error('채팅 오류:', error);
        res.status(500).json({
          error: '질문 처리에 실패했습니다',
          details: error instanceof Error ? error.message : String(error)
        });
      }
    });

    // 단순 질문 응답
    this.app.post('/ask', async (req, res) => {
      try {
        if (!this.isConnected) {
          return res.status(400).json({ error: 'MCP 서버에 연결되지 않았습니다' });
        }

        if (!this.openai) {
          return res.status(400).json({ error: 'OpenAI API 키가 구성되지 않았습니다' });
        }

        const { question } = req.body;

        if (!question) {
          return res.status(400).json({ error: '질문이 필요합니다' });
        }

        console.log(`단일 질문 처리 중: ${question}`);

        const result = await this.processSingleQuestion(question);
        res.json(result);
      } catch (error) {
        console.error('질문 오류:', error);
        res.status(500).json({
          error: '질문 처리에 실패했습니다',
          details: error instanceof Error ? error.message : String(error)
        });
      }
    });

    // 모든 MCP 도구 호출을 위한 일반 엔드포인트
    this.app.post('/mcp/call', async (req, res) => {
      try {
        if (!this.isConnected) {
          return res.status(400).json({ error: 'MCP 서버에 연결되지 않았습니다' });
        }

        const { tool, arguments: toolArgs } = req.body;

        if (!tool) {
          return res.status(400).json({ error: '도구 이름이 필요합니다' });
        }

        console.log(`MCP 도구 호출: ${tool}, 인수:`, toolArgs);

        const result = await this.mcpClient.callTool({
          name: tool,
          arguments: toolArgs || {}
        });

        res.json({
          tool,
          arguments: toolArgs,
          result
        });
      } catch (error) {
        console.error('MCP 호출 오류:', error);
        res.status(500).json({
          error: 'MCP 도구 호출에 실패했습니다',
          details: error instanceof Error ? error.message : String(error)
        });
      }
    });

    // 대화 기록 삭제
    this.app.post('/chat/:sessionId/clear', (req, res) => {
      const { sessionId } = req.params;
      this.conversationHistory.delete(sessionId);
      res.json({ message: `세션 ${sessionId}의 대화 기록이 삭제되었습니다` });
    });

    // 사용 가능한 도구 목록 조회
    this.app.get('/tools', (req, res) => {
      res.json({
        tools: this.tools,
        count: this.tools.length,
        isConnected: this.isConnected
      });
    });
  }

  private async connectToMCPServer(serverPath: string) {
    try {

      console.log('connectToMCPServer')

      // 이미 연결되어 있다면 연결 해제
      if (this.transport) {
        await this.disconnectFromMCPServer();
      }

      // 올바른 명령어와 인수 결정
      const isJs = serverPath.endsWith('.js');
      const command = isJs ? process.execPath : 'node';
      const args = [serverPath];

      console.log(`Enhanced JobMap MCP 서버에 연결 중 111: ${command} ${args.join(' ')}`);

      // 트랜스포트 생성 및 연결
      this.transport = new StdioClientTransport({
        command,
        args
      });

      await this.mcpClient.connect(this.transport);

      // 사용 가능한 도구 목록
      const toolsResult = await this.mcpClient.listTools();
      this.tools = toolsResult.tools.map(tool => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema
      }));

      // 사용 가능한 리소스 목록 (있는 경우)
      try {
        const resourcesResult = await this.mcpClient.listResources();
        this.resources = resourcesResult.resources || [];
      } catch (error) {
        console.log('사용 가능한 리소스가 없거나 리소스 목록 오류:', error);
        this.resources = [];
      }

      this.isConnected = true;
      console.log('Enhanced JobMap MCP 서버에 성공적으로 연결되었습니다');
      console.log('사용 가능한 도구:', this.tools.map(t => t.name));
      console.log('사용 가능한 리소스:', this.resources.map(r => r.uri));

    } catch (error) {
      console.error('Enhanced JobMap MCP 서버 연결 실패:', error);
      this.isConnected = false;
      throw error;
    }
  }

  private async disconnectFromMCPServer() {
    if (this.transport) {
      try {
        await this.transport.close();
      } catch (error) {
        console.error('트랜스포트 종료 오류:', error);
      }
      this.transport = null;
    }
    this.isConnected = false;
    this.tools = [];
    this.resources = [];
    console.log('Enhanced JobMap MCP 서버에서 연결 해제되었습니다');
  }

  private async processNaturalLanguageQuestion(question: string, sessionId: string): Promise<any> {
    if (!this.openai) {
      throw new Error('OpenAI가 초기화되지 않았습니다');
    }

    // 대화 기록 가져오기 또는 생성
    let history = this.conversationHistory.get(sessionId) || [];

    // 사용자 질문을 기록에 추가
    history.push({ role: 'user', content: question });

    // Enhanced JobMap 전용 시스템 프롬프트 생성
    const systemPrompt = this.createEnhancedJobMapSystemPrompt();

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-10) // 컨텍스트를 위해 마지막 10개 메시지 유지
    ];

    try {
      const completion = await this.openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: messages as any,
        tools: this.getEnhancedJobMapToolDefinitions(),
        tool_choice: 'auto',
        temperature: 0.1
      });

      const message = completion.choices[0].message;

      if (message.tool_calls && message.tool_calls.length > 0) {
        // 도구 호출 실행
        const toolCall = message.tool_calls[0];
        const result = await this.executeToolCall(toolCall);

        // 어시스턴트 응답을 기록에 추가
        const assistantResponse = this.formatEnhancedJobMapResponse(result, toolCall.function.name);
        history.push({ role: 'assistant', content: assistantResponse });

        // 대화 기록 업데이트
        this.conversationHistory.set(sessionId, history);

        return {
          response: assistantResponse,
          toolUsed: toolCall.function.name,
          toolResult: result,
          sessionId
        };
      } else {
        const response = message.content || '죄송합니다. 요청을 처리할 수 없습니다.';
        history.push({ role: 'assistant', content: response });
        this.conversationHistory.set(sessionId, history);

        return {
          response,
          sessionId
        };
      }
    } catch (error) {
      console.error('OpenAI API 오류:', error);
      throw new Error('자연어 질문 처리에 실패했습니다');
    }
  }

  private async processSingleQuestion(question: string): Promise<any> {
    if (!this.openai) {
      throw new Error('OpenAI가 초기화되지 않았습니다');
    }

    const systemPrompt = this.createEnhancedJobMapSystemPrompt();

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: question }
    ];

    try {
      const completion = await this.openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: messages as any,
        tools: this.getEnhancedJobMapToolDefinitions(),
        tool_choice: 'auto',
        temperature: 0.1
      });

      const message = completion.choices[0].message;

      if (message.tool_calls && message.tool_calls.length > 0) {
        const toolCall = message.tool_calls[0];
        console.log('도구 호출 감지:', toolCall.function.name);
        const result = await this.executeToolCall(toolCall);
        const response = this.formatEnhancedJobMapResponse(result, toolCall.function.name);

        return {
          response,
          toolUsed: toolCall.function.name,
          toolResult: result
        };
      } else {
        console.log('도구 호출 없음, 일반 응답:', message.content);
        return {
          response: message.content || '죄송합니다. 요청을 처리할 수 없습니다.'
        };
      }
    } catch (error) {
      console.error('OpenAI API 오류:', error);
      throw new Error('질문 처리에 실패했습니다');
    }
  }

  private createEnhancedJobMapSystemPrompt(): string {
    const toolDescriptions = this.tools.map(tool =>
        `- ${tool.name}: ${tool.description}`
    ).join('\n');

    return `당신은 Enhanced JobMap 데이터베이스 전문 어시스턴트입니다. JobMapRaws 테이블을 통해 직무 정보를 관리합니다.

JobMapRaws 테이블 구조:
- Group: 그룹명
- Category: 카테고리 
- JobDetail: 직무 상세 설명 (시험/기술 정보 포함)
- JobTitle: 직무명
- ComeMail: 담당자 이메일
- Tel: 전화번호
- Mobile: 휴대폰번호
- Location: 위치
- Id: UUID 식별자

사용 가능한 도구:
${toolDescriptions}

**중요한 지침:**
1. "전체 데이터가 몇개", "총 몇명", "통계", "얼마나" 질문에는 'get-statistics' 도구를 사용하세요.
2. "모든 직무", "전체 직무", "직무 목록" 등의 질문에는 'list-all-jobs' 도구를 사용하세요.
3. 전화번호나 이메일 검색에는 'search-by-technical-keyword' 도구를 사용하세요 (스마트 검색 지원).
4. "VOC", "RoHS", "EMC" 등 기술 키워드 검색에도 'search-by-technical-keyword' 도구를 사용하세요.
5. 카테고리별 조회에는 'get-jobs-by-category' 도구를 사용하세요.
6. 특정 카테고리 개수 질문에는 'count-by-category' 도구를 사용하세요.
7. "우리회사 대리님 몇분", "전체 인원 현황", "직급별 인원", "회사 총 인원" 등의 질문에는 'count-by-JobTitle' 도구를 사용하세요.
8. 그룹별 조회에는 'get-jobs-by-group' 도구를 사용하세요.
9. 지역/위치별 조회에는 'get-jobs-by-location' 도구를 사용하세요.
10. 복합 검색 조건에는 'advanced-search' 도구를 사용하세요.
11. 카테고리 목록 요청에는 'list-categories' 도구를 사용하세요.
12. 그룹 목록 요청에는 'list-groups' 도구를 사용하세요.
13. 랜덤 추천에는 'get-random-jobs' 도구를 사용하세요.
14. 시스템 상태 확인에는 'health-check' 도구를 사용하세요.

한국어로 친절하고 정확한 답변을 제공하세요. Enhanced JobMap 서버의 모든 기능을 활용하여 최적의 응답을 제공하세요.`;
  }

  private getEnhancedJobMapToolDefinitions() {
    return [
      // 📊 통계 및 개요
      {
        type: 'function' as const,
        function: {
          name: 'get-statistics',
          description: 'JobMap 데이터베이스의 전체 통계 정보를 제공합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },
      // 📊 카테고리별 개수 조회 - 기존 도구들 사이에 추가
      {
        type: 'function' as const,
        function: {
          name: 'count-by-category',
          description: '특정 카테고리의 직무 개수만 빠르게 조회합니다',
          parameters: {
            type: 'object',
            properties: {
              category: {
                type: 'string',
                description: '카테고리 이름 (예: 대리, 과장, 부장 등)'
              }
            },
            required: ['category']
          }
        }
      },

      // 🎯 API 서버의 도구 정의에 추가할 부분
      {
        type: 'function' as const,
        function: {
          name: 'count-by-JobTitle',
          description: '회사 전체 인원 현황과 각 직급별 인원 수를 종합적으로 제공합니다',
          parameters: {
            type: 'object',
            properties: {
              jobTitle: {
                type: 'string',
                description: '특정 직급명 (선택사항 - 없으면 전체 현황 제공)'
              }
            }
          }
        }
      },
      // 📋 전체 조회
      {
        type: 'function' as const,
        function: {
          name: 'list-all-jobs',
          description: '전체 직무 정보를 조회합니다',
          parameters: {
            type: 'object',
            properties: {
              limit: {
                type: 'number',
                description: '표시할 최대 개수 (기본값: 20)'
              }
            }
          }
        }
      },

      // 🔍 스마트 검색
      {
        type: 'function' as const,
        function: {
          name: 'search-by-technical-keyword',
          description: '스마트 검색 - 전화번호, 이메일, 기술 키워드 등을 자동 인식하여 검색합니다',
          parameters: {
            type: 'object',
            properties: {
              keyword: {
                type: 'string',
                description: '검색할 키워드 (전화번호, 이메일, 기술명 등 - 자동 인식)'
              }
            },
            required: ['keyword']
          }
        }
      },

      // 🔍 일반 키워드 검색
      {
        type: 'function' as const,
        function: {
          name: 'search-by-keyword',
          description: '키워드로 직무를 검색합니다 (검색 범위 선택 가능)',
          parameters: {
            type: 'object',
            properties: {
              keyword: {
                type: 'string',
                description: '검색할 키워드'
              },
              searchIn: {
                type: 'string',
                enum: ['all', 'title', 'detail', 'category', 'contact', 'location'],
                description: '검색 범위'
              }
            },
            required: ['keyword']
          }
        }
      },

      // 📂 카테고리별 조회
      {
        type: 'function' as const,
        function: {
          name: 'get-jobs-by-category',
          description: '특정 카테고리의 직무들을 조회합니다',
          parameters: {
            type: 'object',
            properties: {
              category: {
                type: 'string',
                description: '카테고리 이름'
              }
            },
            required: ['category']
          }
        }
      },

      // 🏢 그룹별 조회
      {
        type: 'function' as const,
        function: {
          name: 'get-jobs-by-group',
          description: '특정 그룹의 직무들을 조회합니다',
          parameters: {
            type: 'object',
            properties: {
              group: {
                type: 'string',
                description: '그룹 이름'
              }
            },
            required: ['group']
          }
        }
      },

      // 📍 지역별 조회
      {
        type: 'function' as const,
        function: {
          name: 'get-jobs-by-location',
          description: '특정 지역의 직무들을 조회합니다',
          parameters: {
            type: 'object',
            properties: {
              location: {
                type: 'string',
                description: '지역 이름'
              }
            },
            required: ['location']
          }
        }
      },

      // 🆔 ID별 조회
      {
        type: 'function' as const,
        function: {
          name: 'get-job-by-id',
          description: 'ID로 특정 직무의 상세 정보를 조회합니다',
          parameters: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description: '직무 ID (UUID)'
              }
            },
            required: ['id']
          }
        }
      },

      // 🔍 고급 검색
      {
        type: 'function' as const,
        function: {
          name: 'advanced-search',
          description: '여러 조건을 조합한 고급 검색을 수행합니다',
          parameters: {
            type: 'object',
            properties: {
              keyword: {
                type: 'string',
                description: '키워드 (직무명, 상세설명에서 검색)'
              },
              category: {
                type: 'string',
                description: '카테고리'
              },
              group: {
                type: 'string',
                description: '그룹'
              },
              location: {
                type: 'string',
                description: '지역'
              },
              limit: {
                type: 'number',
                description: '결과 개수 제한 (기본값: 50)'
              }
            }
          }
        }
      },

      // 📊 카테고리 통계
      {
        type: 'function' as const,
        function: {
          name: 'get-category-stats',
          description: '각 카테고리별 상세 통계 정보를 제공합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },

      // 🌐 지역 통계
      {
        type: 'function' as const,
        function: {
          name: 'get-location-stats',
          description: '각 지역별 직무 분포 통계를 제공합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },

      // 📋 목록 조회
      {
        type: 'function' as const,
        function: {
          name: 'list-categories',
          description: '등록된 모든 카테고리 목록을 조회합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },

      {
        type: 'function' as const,
        function: {
          name: 'list-groups',
          description: '등록된 모든 그룹 목록을 조회합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },

      // 📧 연락처 검색
      {
        type: 'function' as const,
        function: {
          name: 'search-by-contact',
          description: '이메일이나 전화번호로 직무 담당자를 검색합니다',
          parameters: {
            type: 'object',
            properties: {
              contact: {
                type: 'string',
                description: '이메일 주소 또는 전화번호'
              },
              contactType: {
                type: 'string',
                enum: ['email', 'phone', 'all'],
                description: '검색 타입 (기본값: all)'
              }
            },
            required: ['contact']
          }
        }
      },

      // 🎲 랜덤 추천
      {
        type: 'function' as const,
        function: {
          name: 'get-random-jobs',
          description: '무작위로 직무들을 추천합니다',
          parameters: {
            type: 'object',
            properties: {
              count: {
                type: 'number',
                description: '추천할 직무 수 (기본값: 3)'
              }
            }
          }
        }
      },

      // 🔄 시스템 상태
      {
        type: 'function' as const,
        function: {
          name: 'health-check',
          description: '데이터베이스 연결 상태 및 기본 정보를 확인합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },

      // 🔄 중복 검사
      {
        type: 'function' as const,
        function: {
          name: 'find-duplicate-jobs',
          description: '중복된 직무명을 가진 항목들을 찾습니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      },

      // ➕ 데이터 관리
      {
        type: 'function' as const,
        function: {
          name: 'create-job-entry',
          description: '새로운 직무 정보를 추가합니다',
          parameters: {
            type: 'object',
            properties: {
              Group: {
                type: 'string',
                description: '그룹명'
              },
              Category: {
                type: 'string',
                description: '카테고리'
              },
              JobDetail: {
                type: 'string',
                description: '직무 상세 설명'
              },
              JobTitle: {
                type: 'string',
                description: '직무명'
              },
              ComeMail: {
                type: 'string',
                description: '담당자 이메일'
              },
              Tel: {
                type: 'string',
                description: '전화번호'
              },
              Mobile: {
                type: 'string',
                description: '휴대폰번호'
              },
              Location: {
                type: 'string',
                description: '위치'
              }
            },
            required: ['id']
          }
        }
      },

      // 🗑️ 삭제
      {
        type: 'function' as const,
        function: {
          name: 'delete-job-entry',
          description: '직무 정보를 삭제합니다',
          parameters: {
            type: 'object',
            properties: {
              id: {
                type: 'string',
                description: '삭제할 직무의 UUID ID'
              }
            },
            required: ['id']
          }
        }
      },

      // 💡 도움말
      {
        type: 'function' as const,
        function: {
          name: 'get-help',
          description: '사용 가능한 모든 기능들에 대한 도움말을 제공합니다',
          parameters: {
            type: 'object',
            properties: {}
          }
        }
      }
    ];
  }

  private async executeToolCall(toolCall: any): Promise<any> {
    const { function: func } = toolCall;
    const { name, arguments: argsString } = func;
    const args = JSON.parse(argsString);

    console.log(`Enhanced 도구 실행: ${name}, 인수:`, args);

    return await this.mcpClient.callTool({
      name,
      arguments: args
    });
  }

  // Enhanced 응답을 자연어로 처리하는 핵심 함수
  private formatEnhancedJobMapResponse(result: any, toolName: string): string {
    try {
      console.log(`Enhanced 도구 응답 (${toolName}):`, JSON.stringify(result, null, 2));

      // MCP 응답 구조 처리 - Enhanced 서버는 이미 자연어 응답을 제공
      if (result.content && Array.isArray(result.content)) {
        for (const item of result.content) {
          if (item.type === 'text' && item.text) {
            // Enhanced 서버의 응답은 이미 완전한 자연어이므로 그대로 반환
            return item.text;
          }
        }
      }

      // result가 직접 배열인 경우 (레거시 호환성)
      if (Array.isArray(result)) {
        return this.formatDataByToolName(result, toolName);
      }

      // result가 객체인 경우 (레거시 호환성)
      if (typeof result === 'object' && result !== null) {
        return this.formatDataByToolName([result], toolName);
      }

      // 문자열인 경우
      if (typeof result === 'string') {
        return result;
      }

      return this.getEnhancedSuccessMessage(toolName);
    } catch (error) {
      console.error('Enhanced 응답 형식화 오류:', error);
      return '요청하신 작업이 완료되었지만, 응답을 정리하는 과정에서 문제가 발생했습니다. 다시 시도해 주세요.';
    }
  }

  // Enhanced 도구별 성공 메시지
  private getEnhancedSuccessMessage(toolName: string): string {
    const messages: { [key: string]: string } = {
      'get-statistics': '✅ JobMap 통계 정보를 성공적으로 조회했습니다.',
      'list-all-jobs': '✅ 전체 직무 목록을 성공적으로 조회했습니다.',
      'search-by-technical-keyword': '✅ 스마트 키워드 검색이 완료되었습니다.',
      'search-by-keyword': '✅ 키워드 검색이 완료되었습니다.',
      'get-jobs-by-category': '✅ 카테고리별 검색이 완료되었습니다.',
      'get-jobs-by-group': '✅ 그룹별 검색이 완료되었습니다.',
      'get-jobs-by-location': '✅ 지역별 검색이 완료되었습니다.',
      'get-job-by-id': '✅ 직무 상세 정보를 성공적으로 조회했습니다.',
      'advanced-search': '✅ 고급 검색이 완료되었습니다.',
      'get-category-stats': '✅ 카테고리별 통계를 성공적으로 조회했습니다.',
      'get-location-stats': '✅ 지역별 통계를 성공적으로 조회했습니다.',
      'list-categories': '✅ 카테고리 목록을 성공적으로 조회했습니다.',
      'list-groups': '✅ 그룹 목록을 성공적으로 조회했습니다.',
      'search-by-contact': '✅ 연락처 검색이 완료되었습니다.',
      'get-random-jobs': '✅ 랜덤 직무 추천이 완료되었습니다.',
      'health-check': '✅ 시스템 상태 확인이 완료되었습니다.',
      'find-duplicate-jobs': '✅ 중복 직무 검사가 완료되었습니다.',
      'create-job-entry': '✅ 새로운 직무가 성공적으로 등록되었습니다!',
      'update-job-entry': '✅ 직무 정보가 성공적으로 수정되었습니다!',
      'delete-job-entry': '✅ 직무 정보가 성공적으로 삭제되었습니다.',
      'get-help': '✅ 도움말 정보를 성공적으로 조회했습니다.'
    };

    return messages[toolName] || '✅ 요청하신 작업이 성공적으로 완료되었습니다.';
  }

  // 레거시 호환성을 위한 데이터 포맷팅 (Enhanced 서버가 원시 데이터를 반환하는 경우)
  private formatDataByToolName(data: any[], toolName: string): string {
    if (!Array.isArray(data)) {
      data = [data];
    }

    if (!data || data.length === 0) {
      return `😔 요청하신 정보를 찾을 수 없습니다.\n\n다른 검색어를 시도해보시거나 전체 목록을 확인해보세요.`;
    }

    // Enhanced 서버에서는 대부분 이미 포맷된 응답을 받으므로 간단한 처리만
    switch (toolName) {
      case 'get-statistics':
        return this.formatSimpleStats(data);
      case 'list-all-jobs':
      case 'search-by-technical-keyword':
      case 'search-by-keyword':
        return this.formatSimpleJobList(data, toolName);
      case 'create-job-entry':
        return `✅ **직무 등록이 완료되었습니다!**\n\n새로운 직무 정보가 데이터베이스에 성공적으로 추가되었습니다.`;
      default:
        return this.formatGenericData(data, toolName);
    }
  }

  private formatSimpleStats(data: any[]): string {
    if (data.length > 0 && data[0].totalJobs !== undefined) {
      const stats = data[0];
      return `📊 **JobMap 통계 현황**\n\n` +
          `📈 총 직무 수: ${stats.totalJobs}개\n` +
          `🏢 그룹 수: ${stats.totalGroups}개\n` +
          `📂 카테고리 수: ${stats.totalCategories}개\n` +
          `📍 지역 수: ${stats.totalLocations}개`;
    }
    return '📊 통계 정보를 조회했습니다.';
  }

  private formatSimpleJobList(jobs: any[], toolName: string): string {
    let response = `📋 **검색 결과 (${toolName})**\n\n`;
    response += `총 **${jobs.length}개**의 직무 정보를 찾았습니다.\n\n`;

    jobs.slice(0, 5).forEach((job, index) => {
      response += `${index + 1}. **${job.JobTitle || '직무명 미정'}**\n`;
      if (job.Category) response += `   📂 카테고리: ${job.Category}\n`;
      if (job.ComeMail) response += `   📧 담당자: ${job.ComeMail}\n`;
      response += '\n';
    });

    if (jobs.length > 5) {
      response += `... 외 ${jobs.length - 5}개 더\n\n`;
    }

    return response + `더 자세한 정보가 필요하시면 말씀해 주세요!`;
  }

  private formatGenericData(data: any[], toolName: string): string {
    return `📊 **검색 결과 (${toolName})**\n\n` +
        `총 **${data.length}개**의 항목을 찾았습니다.\n\n` +
        `더 자세한 정보가 필요하시면 말씀해 주세요!`;
  }

  public start(port: number = 3001) {
    this.app.listen(port, () => {
      console.log(`🚀 Enhanced JobMap MCP API 서버가 포트 ${port}에서 실행 중입니다`);
      console.log(`🌟 Enhanced JobMap MCP Server v2.0.0 지원`);
      console.log(`🌐 웹 인터페이스: http://localhost:${port}`);
      console.log(`💡 API 엔드포인트:`);
      console.log(`  POST /connect - Enhanced JobMap MCP 서버에 연결`);
      console.log(`  POST /chat - 자연어 채팅 (Enhanced 기능)`);
      console.log(`  POST /ask - 단일 질문 (Enhanced 기능)`);
      console.log(`  POST /mcp/call - Enhanced MCP 도구 호출`);
      console.log(`  GET /tools - 사용 가능한 도구 목록`);
      console.log(`  GET /health - 시스템 상태 확인`);
    });

    // 우아한 종료 처리
    process.on('SIGINT', async () => {
      console.log('\n🛑 Enhanced JobMap API 서버를 종료합니다...');
      await this.disconnectFromMCPServer();
      process.exit(0);
    });
  }
}

// Enhanced 서버 시작
const apiServer = new MCPAPIServer();
const port = process.env.PORT ? parseInt(process.env.PORT) : 3001;

console.log(`🔧 Enhanced JobMap MCP API 서버를 시작하는 중...11111`);
console.log(`🤖 OpenAI API 구성됨: ${!!process.env.OPENAI_API_KEY}`);
console.log(`⚡ Enhanced JobMap MCP Server v2.0.0 호환`);

apiServer.start(port);
