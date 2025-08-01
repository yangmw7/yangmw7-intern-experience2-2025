#!/usr/bin/env node

process.env.NODE_ENV = process.env.NODE_ENV || 'development';
if (process.platform === 'win32') {
  if (process.stdout.setEncoding) {
    process.stdout.setEncoding('utf8');
  }
}

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import mariadb from "mariadb";

// 📋 타입 정의
interface JobMapEntry {
  Id: string;
  Group: string | null;
  Category: string;
  JobDetail: string;
  JobTitle: string;
  ComeMail: string;
  Tel: string;
  Mobile: string;
  Location: string | null;
}

interface CategoryStats {
  Category: string;
  jobCount: number;
  groupCount: number;
  locationCount: number;
  groups: string;
}

interface LocationStats {
  Location: string;
  jobCount: number;
  categoryCount: number;
  categories: string;
}

interface DatabaseStats {
  totalJobs: number;
  totalGroups: number;
  totalCategories: number;
  totalLocations: number;
  topCategories: Array<{ Category: string; count: number }>;
}

// 📦 DB 설정
class DatabaseManager {
  private pool: mariadb.Pool;

  constructor() {
    this.pool = mariadb.createPool({
      host: '10.152.255.4',
      user: 'jobmap-viewer',
      password: 'vkfqhcoxkdtndbr!@12',
      database: 'fire',
      port: 13306,
      connectionLimit: 5,
      charset: 'utf8mb4'
    });
  }

  async runAsync(sql: string, params: any[] = []): Promise<void> {
    const conn = await this.pool.getConnection();
    try {
      await conn.query(sql, params);
    } finally {
      conn.release();
    }
  }

  async allAsync(sql: string, params: any[] = []): Promise<any[]> {
    const conn = await this.pool.getConnection();
    try {
      const results = await conn.query(sql, params);
      return Array.isArray(results) ? results : [results];
    } finally {
      conn.release();
    }
  }

  async getAsync(sql: string, params: any[] = []): Promise<any | null> {
    const conn = await this.pool.getConnection();
    try {
      const results = await conn.query(sql, params);
      const resultArray = Array.isArray(results) ? results : [results];
      return resultArray[0] || null;
    } finally {
      conn.release();
    }
  }

  async getSchema(): Promise<string> {
    const conn = await this.pool.getConnection();
    try {
      const rows = await conn.query(`SHOW CREATE TABLE JobMapRaws`);
      return rows[0]['Create Table'];
    } finally {
      conn.release();
    }
  }

  async close() {
    await this.pool.end();
  }
}

// 🌟 자연어 응답 헬퍼 함수들
class ResponseFormatter {
  static formatJobList(jobs: JobMapEntry[], context: string = ""): string {
    if (jobs.length === 0) {
      return "🔍 죄송합니다. 해당하는 직무 정보를 찾을 수 없었습니다.";
    }

    let response = context ? `${context}\n\n` : "";
    response += `📋 총 ${jobs.length}개의 직무 정보를 찾았습니다:\n\n`;

    jobs.forEach((job, index) => {
      response += `${index + 1}. **${job.JobTitle}**\n`;
      response += `   🏢 그룹: ${job.Group || '미지정'}\n`;
      response += `   📂 카테고리: ${job.Category}\n`;
      response += `   📍 위치: ${job.Location || '미지정'}\n`;
      response += `   📞 연락처: ${job.Tel} / ${job.Mobile}\n`;
      response += `   📧 이메일: ${job.ComeMail}\n`;
      response += `   📝 상세: ${job.JobDetail.substring(0, 100)}${job.JobDetail.length > 100 ? '...' : ''}\n\n`;
    });

    return response;
  }

  static formatSingleJob(job: JobMapEntry): string {
    return `✨ **${job.JobTitle}** 상세 정보\n\n` +
        `🏢 **그룹**: ${job.Group || '미지정'}\n` +
        `📂 **카테고리**: ${job.Category}\n` +
        `📍 **위치**: ${job.Location || '미지정'}\n` +
        `📞 **전화**: ${job.Tel}\n` +
        `📱 **휴대폰**: ${job.Mobile}\n` +
        `📧 **이메일**: ${job.ComeMail}\n` +
        `🆔 **ID**: ${job.Id}\n\n` +
        `📝 **직무 상세**:\n${job.JobDetail}`;
  }

  static formatStats(stats: DatabaseStats): string {
    return `📊 **JobMap 통계 현황**\n\n` +
        `📈 총 직무 수: ${stats.totalJobs}개\n` +
        `🏢 그룹 수: ${stats.totalGroups}개\n` +
        `📂 카테고리 수: ${stats.totalCategories}개\n` +
        `📍 지역 수: ${stats.totalLocations}개\n\n` +
        `🔥 **인기 카테고리 TOP 3**:\n` +
        stats.topCategories.map((cat, i) =>
            `${i + 1}. ${cat.Category}: ${cat.count}개`
        ).join('\n');
  }
}

const dbManager = new DatabaseManager();
const server = new McpServer({
  name: "enhanced-job-map-server",
  version: "2.0.0"
});

// 📄 스키마 조회
server.registerResource("schema", "mariadb://jobmap/schema", {
  title: "JobMapRaws Schema",
  description: "JobMapRaws 테이블 구조",
  mimeType: "text/plain"
}, async (uri) => {
  const schema = await dbManager.getSchema();
  return {
    contents: [{
      uri: uri.href,
      text: schema,
      mimeType: "text/plain"
    }]
  };
});

// 🔍 전체 데이터 조회 (개선됨)
server.registerTool("list-all-jobs", {
  title: "List All Jobs",
    description: "전체 직무 정보를 자연어로 출력",
  inputSchema: {
    limit: z.number().optional().describe("표시할 최대 개수 (기본값: 20)")
  }
}, async ({ limit = 20 }) => {
  try {
    const rows = await dbManager.allAsync(
        "SELECT * FROM JobMapRaws ORDER BY JobTitle LIMIT ?",
        [limit]
    );
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `🌟 전체 직무 목록 (최대 ${limit}개)`)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🔍 강화된 키워드 검색 (개선됨)
server.registerTool("search-by-keyword", {
  title: "Search Jobs by Keyword",
  description: "모든 필드에서 키워드로 스마트 검색 (전화번호, 이메일, 직무명, 상세설명, 카테고리, 그룹, 위치)",
  inputSchema: {
    keyword: z.string().describe("검색할 키워드 (전화번호, 이메일, 직무명, 기술명 등)"),
    searchIn: z.enum(["all", "title", "detail", "category", "contact", "location"]).optional().describe("검색 범위 (기본값: all)")
  }
}, async ({ keyword, searchIn = "all" }) => {
  try {
    let sql = "";
    let params: string[] = [];
    let searchContext = "";

    // 키워드 정리 (공백, 하이픈 제거하여 전화번호 검색 개선)
    const cleanKeyword = keyword.replace(/[\s-]/g, '');
    const originalKeyword = keyword;

    switch (searchIn) {
      case "title":
        sql = "SELECT * FROM JobMapRaws WHERE JobTitle LIKE ? ORDER BY JobTitle";
        params = [`%${originalKeyword}%`];
        searchContext = `직무명에서 '${originalKeyword}' 검색 결과`;
        break;
      case "detail":
        sql = "SELECT * FROM JobMapRaws WHERE JobDetail LIKE ? ORDER BY JobTitle";
        params = [`%${originalKeyword}%`];
        searchContext = `직무 상세에서 '${originalKeyword}' 검색 결과`;
        break;
      case "category":
        sql = "SELECT * FROM JobMapRaws WHERE Category LIKE ? ORDER BY JobTitle";
        params = [`%${originalKeyword}%`];
        searchContext = `카테고리에서 '${originalKeyword}' 검색 결과`;
        break;
      case "contact":
        sql = `SELECT * FROM JobMapRaws 
               WHERE ComeMail LIKE ? 
                  OR REPLACE(REPLACE(Tel, '-', ''), ' ', '') LIKE ? 
                  OR REPLACE(REPLACE(Mobile, '-', ''), ' ', '') LIKE ?
               ORDER BY JobTitle`;
        params = [`%${originalKeyword}%`, `%${cleanKeyword}%`, `%${cleanKeyword}%`];
        searchContext = `연락처에서 '${originalKeyword}' 검색 결과`;
        break;
      case "location":
        sql = "SELECT * FROM JobMapRaws WHERE Location LIKE ? ORDER BY JobTitle";
        params = [`%${originalKeyword}%`];
        searchContext = `위치에서 '${originalKeyword}' 검색 결과`;
        break;
      default:
        // 전체 검색 - 모든 필드에서 검색 (전화번호는 하이픈, 공백 제거하여 검색)
        sql = `SELECT * FROM JobMapRaws 
               WHERE JobTitle LIKE ? 
                  OR JobDetail LIKE ? 
                  OR Category LIKE ? 
                  OR \`Group\` LIKE ?
                  OR Location LIKE ?
                  OR ComeMail LIKE ? 
                  OR REPLACE(REPLACE(Tel, '-', ''), ' ', '') LIKE ? 
                  OR REPLACE(REPLACE(Mobile, '-', ''), ' ', '') LIKE ?
               ORDER BY 
                 CASE 
                   WHEN JobTitle LIKE ? THEN 1
                   WHEN Category LIKE ? THEN 2
                   WHEN REPLACE(REPLACE(Tel, '-', ''), ' ', '') LIKE ? OR REPLACE(REPLACE(Mobile, '-', ''), ' ', '') LIKE ? THEN 3
                   WHEN ComeMail LIKE ? THEN 4
                   ELSE 5
                 END, JobTitle`;
        params = [
          `%${originalKeyword}%`, `%${originalKeyword}%`, `%${originalKeyword}%`, `%${originalKeyword}%`,
          `%${originalKeyword}%`, `%${originalKeyword}%`, `%${cleanKeyword}%`, `%${cleanKeyword}%`,
          `%${originalKeyword}%`, `%${originalKeyword}%`, `%${cleanKeyword}%`, `%${cleanKeyword}%`, `%${originalKeyword}%`
        ];
        searchContext = `'${originalKeyword}' 통합 스마트 검색 결과`;
    }

    const rows = await dbManager.allAsync(sql, params);
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `🔍 ${searchContext}`)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 검색 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 📊 통계 정보
server.registerTool("get-statistics", {
  title: "Get JobMap Statistics",
  description: "JobMap 데이터베이스의 통계 정보를 제공",
  inputSchema: {}
}, async () => {
  try {
    const [totalJobs] = await dbManager.allAsync("SELECT COUNT(*) as count FROM JobMapRaws");
    const [totalGroups] = await dbManager.allAsync("SELECT COUNT(DISTINCT `Group`) as count FROM JobMapRaws WHERE `Group` IS NOT NULL");
    const [totalCategories] = await dbManager.allAsync("SELECT COUNT(DISTINCT Category) as count FROM JobMapRaws");
    const [totalLocations] = await dbManager.allAsync("SELECT COUNT(DISTINCT Location) as count FROM JobMapRaws WHERE Location IS NOT NULL");

    const topCategories = await dbManager.allAsync(`
      SELECT Category, COUNT(*) as count
      FROM JobMapRaws
      GROUP BY Category
      ORDER BY count DESC
        LIMIT 3
    `);

    const stats = {
      totalJobs: totalJobs.count,
      totalGroups: totalGroups.count,
      totalCategories: totalCategories.count,
      totalLocations: totalLocations.count,
      topCategories
    };

    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatStats(stats)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 통계 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🎯 카테고리별 조회
// 🔧 수정된 get-jobs-by-category - 개수 정보 포함
server.registerTool("get-jobs-by-category", {
  title: "Get Jobs by Category",
  description: "특정 카테고리의 직무들을 조회하고 개수 정보를 제공합니다",
  inputSchema: {
    category: z.string().describe("카테고리 이름 (예: 대리, 과장, 부장 등)")
  }
}, async ({ category }) => {
  try {
    // 정확한 일치와 부분 일치 모두 시도
    let rows = await dbManager.allAsync(
        "SELECT * FROM JobMapRaws WHERE Category = ? ORDER BY JobTitle",
        [category]
    );

    // 정확한 일치가 없으면 부분 일치 시도 (LIKE 검색)
    if (rows.length === 0) {
      console.log(`정확한 카테고리 '${category}' 없음, 부분 일치 검색 시도`);
      rows = await dbManager.allAsync(
          "SELECT * FROM JobMapRaws WHERE Category LIKE ? ORDER BY JobTitle",
          [`%${category}%`]
      );
    }

    // 개수 정보가 포함된 응답 생성
    const count = rows.length;
    const categoryDisplay = rows.length > 0 ? rows[0].Category : category;

    let responseText = "";

    if (count === 0) {
      responseText = `😔 '${category}' 카테고리에 해당하는 직무를 찾을 수 없습니다.\n\n`;
      responseText += `💡 다음과 같이 시도해보세요:\n`;
      responseText += `- 정확한 카테고리명 확인\n`;
      responseText += `- '카테고리 목록 보여줘' 명령으로 전체 카테고리 확인\n`;
      responseText += `- 다른 검색어 사용`;
    } else {
      // 개수 정보를 먼저 강조
      responseText = `📊 **'${categoryDisplay}' 카테고리 현황**\n\n`;
      responseText += `👥 총 **${count}명**의 담당자가 있습니다.\n\n`;

      // 상세 목록 (최대 10개까지만 표시)
      responseText += `📋 **상세 목록:**\n\n`;

      const displayRows = rows.slice(0, 10);
      displayRows.forEach((job, index) => {
        responseText += `${index + 1}. **${job.JobTitle || '직무명 미정'}**\n`;
        if (job.ComeMail) responseText += `   📧 ${job.ComeMail}\n`;
        if (job.Tel || job.Mobile) {
          const phone = job.Tel || job.Mobile;
          responseText += `   📞 ${phone}\n`;
        }
        if (job.Location) responseText += `   📍 ${job.Location}\n`;
        responseText += `\n`;
      });

      // 더 많은 결과가 있는 경우
      if (rows.length > 10) {
        responseText += `... 외 ${rows.length - 10}명 더 있습니다.\n\n`;
        responseText += `전체 목록을 보려면 "전체 ${categoryDisplay} 목록 보여줘"라고 말씀하세요.`;
      }
    }

    return {
      content: [{
        type: "text",
        text: responseText
      }]
    };

  } catch (e) {
    console.error('카테고리 조회 오류:', e);
    return {
      content: [{
        type: "text",
        text: `❌ 카테고리 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 👥 직급별 인원 현황 조회 도구 - BigInt 오류 수정
server.registerTool("count-by-JobTitle", {
  title: "Count by Job Title",
  description: "회사 전체 인원 현황과 각 직급별 인원 수를 종합적으로 제공합니다",
  inputSchema: {
    jobTitle: z.string().optional().describe("특정 직급명 (선택사항 - 없으면 전체 현황 제공)")
  }
}, async ({ jobTitle }) => {
  try {
    let responseText = "";

    // 1. 전체 인원 수 조회 (BigInt 변환 처리)
    const totalCountResult = await dbManager.allAsync(
        "SELECT COUNT(*) as totalCount FROM JobMapRaws WHERE JobTitle IS NOT NULL AND JobTitle != ''",
        []
    );
    // BigInt를 Number로 변환
    const totalCount = Number(totalCountResult[0]?.totalCount || 0);

    // 2. 직급별 인원 현황 조회 (BigInt 변환 처리)
    const jobTitleStats = await dbManager.allAsync(`
      SELECT JobTitle, COUNT(*) as count
      FROM JobMapRaws
      WHERE JobTitle IS NOT NULL AND JobTitle != ''
      GROUP BY JobTitle
      ORDER BY count DESC, JobTitle ASC
        LIMIT 20
    `, []);

    // BigInt 변환 처리
    const processedStats = jobTitleStats.map(job => ({
      JobTitle: job.JobTitle,
      count: Number(job.count) // BigInt를 Number로 변환
    }));

    // 응답 생성
    responseText = `👥 **회사 전체 인원 현황**\n\n`;
    responseText += `📊 **총 근무 인원: ${totalCount}명**\n\n`;

    if (jobTitle) {
      // 특정 직급 조회한 경우
      const specificJob = processedStats.find(job =>
          job.JobTitle.toLowerCase().includes(jobTitle.toLowerCase()) ||
          jobTitle.toLowerCase().includes(job.JobTitle.toLowerCase())
      );

      if (specificJob) {
        responseText += `🎯 **${specificJob.JobTitle}: ${specificJob.count}명**\n\n`;
      } else {
        responseText += `😔 '${jobTitle}' 직급을 찾을 수 없습니다.\n\n`;
      }
    }

    // 전체 직급별 현황 표시
    responseText += `📋 **직급별 상세 현황:**\n\n`;

    processedStats.forEach((job, index) => {
      // 안전한 퍼센트 계산
      let percentage = 0;
      if (totalCount > 0 && job.count > 0) {
        percentage = parseFloat(((job.count / totalCount) * 100).toFixed(1));
      }
      responseText += `${index + 1}. **${job.JobTitle}**: ${job.count}명 (${percentage}%)\n`;
    });

    if (processedStats.length === 20) {
      responseText += `\n📌 상위 20개 직급만 표시됨\n`;
    }

    // 요약 통계
    responseText += `\n📊 **요약:**\n`;
    responseText += `• 총 근무 인원: **${totalCount}명**\n`;
    responseText += `• 직급 종류: **${processedStats.length}개**\n`;

    if (processedStats.length > 0) {
      const topJob = processedStats[0];
      responseText += `• 최다 직급: **${topJob.JobTitle}** (${topJob.count}명)\n`;
    }

    return {
      content: [{
        type: "text",
        text: responseText
      }]
    };

  } catch (e) {
    console.error('직급별 인원 조회 오류:', e);
    return {
      content: [{
        type: "text",
        text: `❌ 직급별 인원 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});


// 📊 추가: 전용 개수 조회 도구
server.registerTool("count-by-category", {
  title: "Count Jobs by Category",
  description: "특정 카테고리의 직무 개수만 빠르게 조회합니다",
  inputSchema: {
    category: z.string().describe("카테고리 이름")
  }
}, async ({ category }) => {
  try {
    // 정확한 일치 개수
    let countResult = await dbManager.allAsync(
        "SELECT COUNT(*) as count FROM JobMapRaws WHERE Category = ?",
        [category]
    );

    let exactCount = countResult[0]?.count || 0;

    // 정확한 일치가 없으면 부분 일치 시도
    if (exactCount === 0) {
      countResult = await dbManager.allAsync(
          "SELECT COUNT(*) as count FROM JobMapRaws WHERE Category LIKE ?",
          [`%${category}%`]
      );
      exactCount = countResult[0]?.count || 0;
    }

    let responseText = "";
    if (exactCount === 0) {
      responseText = `😔 '${category}' 카테고리에 해당하는 직무가 없습니다.`;
    } else {
      responseText = `📊 **'${category}' 카테고리**에는 총 **${exactCount}명**의 담당자가 있습니다.`;
    }

    return {
      content: [{
        type: "text",
        text: responseText
      }]
    };

  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 개수 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🏢 그룹별 조회
server.registerTool("get-jobs-by-group", {
  title: "Get Jobs by Group",
  description: "특정 그룹의 직무들을 조회",
  inputSchema: {
    group: z.string().describe("그룹 이름")
  }
}, async ({ group }) => {
  try {
    const rows = await dbManager.allAsync(
        "SELECT * FROM JobMapRaws WHERE `Group` = ? ORDER BY JobTitle",
        [group]
    );
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `🏢 '${group}' 그룹 직무 목록`)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 그룹 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 📍 지역별 조회
server.registerTool("get-jobs-by-location", {
  title: "Get Jobs by Location",
  description: "특정 지역의 직무들을 조회",
  inputSchema: {
    location: z.string().describe("지역 이름")
  }
}, async ({ location }) => {
  try {
    const rows = await dbManager.allAsync(
        "SELECT * FROM JobMapRaws WHERE Location LIKE ? ORDER BY JobTitle",
        [`%${location}%`]
    );
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `📍 '${location}' 지역 직무 목록`)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 지역 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🆔 ID로 특정 직무 조회
server.registerTool("get-job-by-id", {
  title: "Get Job by ID",
  description: "ID로 특정 직무의 상세 정보를 조회",
  inputSchema: {
    id: z.string().describe("직무 ID (UUID)")
  }
}, async ({ id }) => {
  try {
    const job = await dbManager.getAsync("SELECT * FROM JobMapRaws WHERE Id = ?", [id]);

    if (!job) {
      return {
        content: [{
          type: "text",
          text: `❌ ID '${id}'에 해당하는 직무를 찾을 수 없습니다.`
        }]
      };
    }

    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatSingleJob(job)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 직무 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 📝 사용 가능한 카테고리 목록
server.registerTool("list-categories", {
  title: "List Available Categories",
  description: "등록된 모든 카테고리 목록을 조회",
  inputSchema: {}
}, async () => {
  try {
    const rows = await dbManager.allAsync(`
      SELECT Category, COUNT(*) as jobCount
      FROM JobMapRaws
      GROUP BY Category
      ORDER BY Category
    `);

    let response = "📂 **등록된 카테고리 목록**\n\n";
    rows.forEach((row, index) => {
      response += `${index + 1}. **${row.Category}** (${row.jobCount}개 직무)\n`;
    });

    return {
      content: [{
        type: "text",
        text: response
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 카테고리 목록 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🏢 사용 가능한 그룹 목록
server.registerTool("list-groups", {
  title: "List Available Groups",
  description: "등록된 모든 그룹 목록을 조회",
  inputSchema: {}
}, async () => {
  try {
    const rows = await dbManager.allAsync(`
      SELECT \`Group\`, COUNT(*) as jobCount
      FROM JobMapRaws
      WHERE \`Group\` IS NOT NULL
      GROUP BY \`Group\`
      ORDER BY \`Group\`
    `);

    let response = "🏢 **등록된 그룹 목록**\n\n";
    rows.forEach((row, index) => {
      response += `${index + 1}. **${row.Group}** (${row.jobCount}개 직무)\n`;
    });

    return {
      content: [{
        type: "text",
        text: response
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 그룹 목록 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// ➕ 신규 직무 추가 (개선됨)
server.registerTool("create-job-entry", {
  title: "Create Job Entry",
  description: "새로운 직무 정보를 추가",
  inputSchema: {
    Group: z.string().nullable().describe("그룹"),
    Category: z.string().describe("카테고리"),
    JobDetail: z.string().describe("직무 설명"),
    JobTitle: z.string().describe("직무명"),
    ComeMail: z.string().email().describe("이메일"),
    Tel: z.string().describe("전화번호"),
    Mobile: z.string().describe("휴대폰번호"),
    Location: z.string().nullable().describe("위치"),
    Id: z.string().uuid().describe("UUID ID")
  }
}, async (input) => {
  try {
    await dbManager.runAsync(`
      INSERT INTO JobMapRaws (
        \`Group\`, Category, JobDetail, JobTitle,
        ComeMail, Tel, Mobile, Location, Id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      input.Group,
      input.Category,
      input.JobDetail,
      input.JobTitle,
      input.ComeMail,
      input.Tel,
      input.Mobile,
      input.Location,
      input.Id
    ]);

    return {
      content: [{
        type: "text",
        text: `✅ **직무 정보가 성공적으로 등록되었습니다!**\n\n` +
            `📋 **직무명**: ${input.JobTitle}\n` +
            `📂 **카테고리**: ${input.Category}\n` +
            `🏢 **그룹**: ${input.Group || '미지정'}\n` +
            `📍 **위치**: ${input.Location || '미지정'}\n` +
            `🆔 **ID**: ${input.Id}\n\n` +
            `이제 검색을 통해 해당 직무를 찾을 수 있습니다! 🎉`
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 직무 등록 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// ✏️ 직무 정보 수정
server.registerTool("update-job-entry", {
  title: "Update Job Entry",
  description: "기존 직무 정보를 수정",
  inputSchema: {
    id: z.string().uuid().describe("수정할 직무의 UUID ID"),
    Group: z.string().nullable().optional().describe("그룹"),
    Category: z.string().optional().describe("카테고리"),
    JobDetail: z.string().optional().describe("직무 설명"),
    JobTitle: z.string().optional().describe("직무명"),
    ComeMail: z.string().email().optional().describe("이메일"),
    Tel: z.string().optional().describe("전화번호"),
    Mobile: z.string().optional().describe("휴대폰번호"),
    Location: z.string().nullable().optional().describe("위치")
  }
}, async (input: any) => {
  try {
    const existingJob = await dbManager.getAsync("SELECT * FROM JobMapRaws WHERE Id = ?", [input.id]);

    if (!existingJob) {
      return {
        content: [{
          type: "text",
          text: `❌ ID '${input.id}'에 해당하는 직무를 찾을 수 없습니다.`
        }]
      };
    }

    const updateFields: string[] = [];
    const updateValues: any[] = [];

    Object.entries(input).forEach(([key, value]) => {
      if (key !== 'id' && value !== undefined) {
        updateFields.push(`\`${key}\` = ?`);
        updateValues.push(value);
      }
    });

    if (updateFields.length === 0) {
      return {
        content: [{
          type: "text",
          text: "❌ 수정할 필드가 제공되지 않았습니다."
        }]
      };
    }

    updateValues.push(input.id);

    await dbManager.runAsync(
        `UPDATE JobMapRaws SET ${updateFields.join(', ')} WHERE Id = ?`,
        updateValues
    );

    const updatedFields = Object.keys(input).filter(k => k !== 'id' && (input as any)[k] !== undefined);

    return {
      content: [{
        type: "text",
        text: `✅ **직무 정보가 성공적으로 수정되었습니다!**\n\n` +
            `📋 **직무명**: ${existingJob.JobTitle}\n` +
            `🆔 **ID**: ${input.id}\n\n` +
            `수정된 필드: ${updatedFields.join(', ')}`
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 직무 수정 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🗑️ 직무 삭제
server.registerTool("delete-job-entry", {
  title: "Delete Job Entry",
  description: "직무 정보를 삭제",
  inputSchema: {
    id: z.string().uuid().describe("삭제할 직무의 UUID ID")
  }
}, async ({ id }) => {
  try {
    const existingJob = await dbManager.getAsync("SELECT JobTitle FROM JobMapRaws WHERE Id = ?", [id]);

    if (!existingJob) {
      return {
        content: [{
          type: "text",
          text: `❌ ID '${id}'에 해당하는 직무를 찾을 수 없습니다.`
        }]
      };
    }

    await dbManager.runAsync("DELETE FROM JobMapRaws WHERE Id = ?", [id]);

    return {
      content: [{
        type: "text",
        text: `✅ **직무 정보가 성공적으로 삭제되었습니다.**\n\n` +
            `📋 **삭제된 직무**: ${existingJob.JobTitle}\n` +
            `🆔 **ID**: ${id}`
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 직무 삭제 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🔄 중복 직무 찾기
server.registerTool("find-duplicate-jobs", {
  title: "Find Duplicate Jobs",
  description: "중복된 직무명을 가진 항목들을 찾기",
  inputSchema: {}
}, async () => {
  try {
    const rows = await dbManager.allAsync(`
      SELECT JobTitle, COUNT(*) as count, GROUP_CONCAT(Id) as ids
      FROM JobMapRaws
      GROUP BY JobTitle
      HAVING count > 1
      ORDER BY count DESC
    `);

    if (rows.length === 0) {
      return {
        content: [{
          type: "text",
          text: "✅ 중복된 직무명이 발견되지 않았습니다. 데이터가 깔끔하게 관리되고 있네요! 🎉"
        }]
      };
    }

    let response = `⚠️ **중복된 직무명 발견** (총 ${rows.length}개)\n\n`;
    rows.forEach((row, index) => {
      response += `${index + 1}. **${row.JobTitle}** (${row.count}개 중복)\n`;
      response += `   🆔 ID들: ${row.ids}\n\n`;
    });

    return {
      content: [{
        type: "text",
        text: response
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 중복 검사 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🔧 수정된 search-by-technical-keyword - SQL 구문 오류 해결
server.registerTool("search-by-technical-keyword", {
  title: "Smart Search by Technical Keyword",
  description: "스마트 검색 - 전화번호, 이메일, 기술 키워드를 자동 인식하여 검색합니다",
  inputSchema: {
    keyword: z.string().describe("검색할 키워드 (전화번호, 이메일, 기술명 등 - 자동 인식)")
  }
}, async ({ keyword }) => {
  try {
    let searchQuery = "";
    let searchParams = [];
    let searchType = "";

    // 🔍 키워드 패턴 자동 인식
    const phonePattern = /^\d{3}-\d{4}-\d{4}$|^\d{11}$|^\d{3}-\d{3,4}-\d{4}$/;
    const emailPattern = /@/;

    if (phonePattern.test(keyword.replace(/\s/g, ''))) {
      // 📞 전화번호 검색 - Tel, Mobile 컬럼에서 검색
      searchType = "전화번호";
      searchQuery = `
        SELECT * FROM JobMapRaws
        WHERE Tel LIKE ? OR Mobile LIKE ?
        ORDER BY JobTitle
      `;
      const searchKeyword = `%${keyword}%`;
      searchParams = [searchKeyword, searchKeyword];

    } else if (emailPattern.test(keyword)) {
      // 📧 이메일 검색 - ComeMail 컬럼에서 검색
      searchType = "이메일";
      searchQuery = `
        SELECT * FROM JobMapRaws
        WHERE ComeMail LIKE ?
        ORDER BY JobTitle
      `;
      searchParams = [`%${keyword}%`];

    } else {
      // 🔬 기술 키워드 검색 - 전체 컬럼에서 검색 (Group을 백틱으로 감쌈)
      searchType = "기술 키워드";
      searchQuery = `
        SELECT * FROM JobMapRaws
        WHERE JobDetail LIKE ?
           OR JobTitle LIKE ?
           OR Category LIKE ?
           OR \`Group\` LIKE ?
           OR Location LIKE ?
        ORDER BY JobTitle
      `;
      const searchKeyword = `%${keyword}%`;
      searchParams = [searchKeyword, searchKeyword, searchKeyword, searchKeyword, searchKeyword];
    }

    console.log(`🔍 스마트 검색 실행: ${searchType} - "${keyword}"`);
    console.log(`📋 SQL 쿼리: ${searchQuery}`);

    const rows = await dbManager.allAsync(searchQuery, searchParams);

    if (rows.length === 0) {
      // 검색 결과가 없는 경우 전체 컬럼 검색 시도 (Group을 백틱으로 감쌈)
      console.log(`🔄 ${searchType} 검색 실패, 전체 검색 시도`);

      const fallbackQuery = `
        SELECT * FROM JobMapRaws
        WHERE JobDetail LIKE ?
           OR JobTitle LIKE ?
           OR Category LIKE ?
           OR \`Group\` LIKE ?
           OR Location LIKE ?
           OR ComeMail LIKE ?
           OR Tel LIKE ?
           OR Mobile LIKE ?
        ORDER BY JobTitle
      `;
      const fallbackKeyword = `%${keyword}%`;
      const fallbackParams = Array(8).fill(fallbackKeyword);

      const fallbackRows = await dbManager.allAsync(fallbackQuery, fallbackParams);

      if (fallbackRows.length > 0) {
        return {
          content: [{
            type: "text",
            text: ResponseFormatter.formatJobList(fallbackRows, `🔍 '${keyword}' 전체 검색 결과 (${searchType} → 전체 검색)`)
          }]
        };
      }
    }

    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `🔍 '${keyword}' ${searchType} 검색 결과`)
      }]
    };

  } catch (e) {
    console.error('스마트 검색 오류:', e);
    return {
      content: [{
        type: "text",
        text: `❌ 검색 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 💡 도움말 도구
server.registerTool("get-help", {
  title: "Get Help",
  description: "사용 가능한 모든 기능들에 대한 도움말을 제공",
  inputSchema: {}
}, async () => {
  const helpText = `
🌟 **Enhanced JobMap MCP Server 도움말**

📋 **조회 기능**:
• \`list-all-jobs\` - 전체 직무 목록 조회
• \`search-by-keyword\` - 키워드로 직무 검색
• \`get-job-by-id\` - ID로 특정 직무 조회
• \`get-jobs-by-category\` - 카테고리별 직무 조회
• \`get-jobs-by-group\` - 그룹별 직무 조회
• \`get-jobs-by-location\` - 지역별 직무 조회

📊 **정보 및 통계**:
• \`get-statistics\` - 전체 통계 정보
• \`list-categories\` - 사용 가능한 카테고리 목록
• \`list-groups\` - 사용 가능한 그룹 목록
• \`find-duplicate-jobs\` - 중복 직무 찾기

✏️ **데이터 관리**:
• \`create-job-entry\` - 새 직무 추가
• \`update-job-entry\` - 기존 직무 수정
• \`delete-job-entry\` - 직무 삭제

🔧 **기타**:
• \`search-by-technical-keyword\` - 기술 키워드 검색 (레거시)
• \`get-help\` - 이 도움말 보기

💡 **사용 팁**:
- 모든 응답은 자연어로 포맷되어 읽기 쉽습니다
- 검색 시 부분 일치로 동작하므로 정확한 단어가 아니어도 됩니다
- 오류 발생 시 친절한 메시지와 함께 문제를 알려드립니다
  `;

  return {
    content: [{
      type: "text",
      text: helpText
    }]
  };
});

// 🔍 고급 검색 (복합 조건)
server.registerTool("advanced-search", {
  title: "Advanced Search",
  description: "여러 조건을 조합한 고급 검색",
  inputSchema: {
    keyword: z.string().optional().describe("키워드 (직무명, 상세설명에서 검색)"),
    category: z.string().optional().describe("카테고리"),
    group: z.string().optional().describe("그룹"),
    location: z.string().optional().describe("지역"),
    limit: z.number().optional().describe("결과 개수 제한 (기본값: 50)")
  }
}, async ({ keyword, category, group, location, limit = 50 }) => {
  try {
    let whereClauses = [];
    let params = [];
    let searchDesc = [];

    if (keyword) {
      whereClauses.push("(JobTitle LIKE ? OR JobDetail LIKE ?)");
      params.push(`%${keyword}%`, `%${keyword}%`);
      searchDesc.push(`키워드: '${keyword}'`);
    }

    if (category) {
      whereClauses.push("Category = ?");
      params.push(category);
      searchDesc.push(`카테고리: '${category}'`);
    }

    if (group) {
      whereClauses.push("`Group` = ?");
      params.push(group);
      searchDesc.push(`그룹: '${group}'`);
    }

    if (location) {
      whereClauses.push("Location LIKE ?");
      params.push(`%${location}%`);
      searchDesc.push(`지역: '${location}'`);
    }

    if (whereClauses.length === 0) {
      return {
        content: [{
          type: "text",
          text: "❌ 최소 하나의 검색 조건을 입력해주세요."
        }]
      };
    }

    const sql = `SELECT * FROM JobMapRaws WHERE ${whereClauses.join(' AND ')} ORDER BY JobTitle LIMIT ?`;
    params.push(limit);

    const rows = await dbManager.allAsync(sql, params);

    const context = `🔍 고급 검색 결과 (${searchDesc.join(', ')})`;
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, context)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 고급 검색 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 📈 카테고리별 통계
server.registerTool("get-category-stats", {
  title: "Get Category Statistics",
  description: "각 카테고리별 상세 통계 정보",
  inputSchema: {}
}, async () => {
  try {
    const stats: CategoryStats[] = await dbManager.allAsync(`
      SELECT
        Category,
        COUNT(*) as jobCount,
        COUNT(DISTINCT \`Group\`) as groupCount,
        COUNT(DISTINCT Location) as locationCount,
        GROUP_CONCAT(DISTINCT \`Group\`) as groups
      FROM JobMapRaws
      GROUP BY Category
      ORDER BY jobCount DESC
    `);

    let response = "📊 **카테고리별 상세 통계**\n\n";

    stats.forEach((stat, index) => {
      const groups = stat.groups ? stat.groups.split(',').filter((g: string) => g !== 'null').join(', ') : '없음';
      response += `${index + 1}. **${stat.Category}**\n`;
      response += `   📈 직무 수: ${stat.jobCount}개\n`;
      response += `   🏢 그룹 수: ${stat.groupCount}개\n`;
      response += `   📍 지역 수: ${stat.locationCount}개\n`;
      response += `   🏢 포함 그룹: ${groups}\n\n`;
    });

    return {
      content: [{
        type: "text",
        text: response
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 카테고리 통계 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🌐 지역별 통계
server.registerTool("get-location-stats", {
  title: "Get Location Statistics",
  description: "각 지역별 직무 분포 통계",
  inputSchema: {}
}, async () => {
  try {
    const stats: LocationStats[] = await dbManager.allAsync(`
      SELECT
        COALESCE(Location, '미지정') as Location,
        COUNT(*) as jobCount,
        COUNT(DISTINCT Category) as categoryCount,
        GROUP_CONCAT(DISTINCT Category) as categories
      FROM JobMapRaws
      GROUP BY Location
      ORDER BY jobCount DESC
    `);

    let response = "🌐 **지역별 직무 분포 통계**\n\n";

    stats.forEach((stat, index) => {
      const categories = stat.categories ? stat.categories.split(',').slice(0, 3).join(', ') : '없음';
      const moreCategories = stat.categories && stat.categories.split(',').length > 3 ? ` 외 ${stat.categories.split(',').length - 3}개` : '';

      response += `${index + 1}. **${stat.Location}**\n`;
      response += `   📈 직무 수: ${stat.jobCount}개\n`;
      response += `   📂 카테고리 수: ${stat.categoryCount}개\n`;
      response += `   📂 주요 카테고리: ${categories}${moreCategories}\n\n`;
    });

    return {
      content: [{
        type: "text",
        text: response
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 지역 통계 조회 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 📧 연락처 검색
server.registerTool("search-by-contact", {
  title: "Search by Contact",
  description: "이메일이나 전화번호로 직무 담당자 검색",
  inputSchema: {
    contact: z.string().describe("이메일 주소 또는 전화번호"),
    contactType: z.enum(["email", "phone", "all"]).optional().describe("검색 타입 (기본값: all)")
  }
}, async ({ contact, contactType = "all" }) => {
  try {
    let sql = "";
    let params = [];
    let searchDesc = "";

    switch (contactType) {
      case "email":
        sql = "SELECT * FROM JobMapRaws WHERE ComeMail LIKE ? ORDER BY JobTitle";
        params = [`%${contact}%`];
        searchDesc = `이메일 '${contact}' 검색 결과`;
        break;
      case "phone":
        sql = "SELECT * FROM JobMapRaws WHERE Tel LIKE ? OR Mobile LIKE ? ORDER BY JobTitle";
        params = [`%${contact}%`, `%${contact}%`];
        searchDesc = `전화번호 '${contact}' 검색 결과`;
        break;
      default:
        sql = "SELECT * FROM JobMapRaws WHERE ComeMail LIKE ? OR Tel LIKE ? OR Mobile LIKE ? ORDER BY JobTitle";
        params = [`%${contact}%`, `%${contact}%`, `%${contact}%`];
        searchDesc = `연락처 '${contact}' 통합 검색 결과`;
    }

    const rows = await dbManager.allAsync(sql, params);
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `📧 ${searchDesc}`)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 연락처 검색 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🔀 랜덤 직무 추천
server.registerTool("get-random-jobs", {
  title: "Get Random Jobs",
  description: "무작위로 직무들을 추천",
  inputSchema: {
    count: z.number().optional().describe("추천할 직무 수 (기본값: 3)")
  }
}, async ({ count = 3 }) => {
  try {
    const rows = await dbManager.allAsync(
        "SELECT * FROM JobMapRaws ORDER BY RAND() LIMIT ?",
        [count]
    );
    return {
      content: [{
        type: "text",
        text: ResponseFormatter.formatJobList(rows, `🎲 오늘의 추천 직무 ${count}개`)
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 랜덤 직무 추천 중 오류가 발생했습니다: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🔄 데이터베이스 상태 체크
server.registerTool("health-check", {
  title: "Database Health Check",
  description: "데이터베이스 연결 상태 및 기본 정보 확인",
  inputSchema: {}
}, async () => {
  try {
    const startTime = Date.now();
    const result = await dbManager.allAsync("SELECT COUNT(*) as count FROM JobMapRaws");
    const responseTime = Date.now() - startTime;

    const serverInfo = await dbManager.allAsync("SELECT VERSION() as version");
    const tableInfo = await dbManager.allAsync("SHOW TABLE STATUS LIKE 'JobMapRaws'");

    return {
      content: [{
        type: "text",
        text: `✅ **데이터베이스 상태 체크 완료**\n\n` +
            `🔗 **연결 상태**: 정상\n` +
            `⚡ **응답 시간**: ${responseTime}ms\n` +
            `🗄️ **서버 버전**: ${serverInfo[0].version}\n` +
            `📊 **총 레코드 수**: ${result[0].count}개\n` +
            `📈 **테이블 크기**: ${tableInfo[0].Data_length} bytes\n` +
            `🕐 **마지막 업데이트**: ${tableInfo[0].Update_time || '정보 없음'}\n\n` +
            `모든 시스템이 정상적으로 작동하고 있습니다! 🎉`
      }]
    };
  } catch (e) {
    return {
      content: [{
        type: "text",
        text: `❌ 데이터베이스 상태 체크 실패: ${e instanceof Error ? e.message : String(e)}`
      }]
    };
  }
});

// 🎛️ 시그널 핸들러
process.on('SIGINT', () => {
  console.log('\n🔄 서버를 정상적으로 종료하는 중...');
  dbManager.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🔄 서버를 정상적으로 종료하는 중...');
  dbManager.close();
  process.exit(0);
});

// 🚀 서버 시작
async function main() {
  try {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("🌟 Enhanced JobMap MCP Server v2.0.0 running via stdio...");
    console.error("📚 사용 가능한 도구들을 보려면 'get-help' 도구를 사용하세요!");
  } catch (error) {
    console.error("❌ 서버 시작 실패:", error);
    await dbManager.close();
    process.exit(1);
  }
}

main().catch(async (e) => {
  console.error("❌ 서버 오류:", e);
  await dbManager.close();
  process.exit(1);
});