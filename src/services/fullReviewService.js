/**
 * fullReviewService.js — 完整 PR 審查（Jira 需求 + 程式碼品質）
 * 透過 Claude Agent SDK 協調 review-pr-orchestrator agent
 */
import { query } from '@anthropic-ai/claude-agent-sdk';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { jsonrepair } from 'jsonrepair';
import { config } from '../config.js';

delete process.env.CLAUDECODE;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const agentsDir = path.join(__dirname, '../../.claude/agents');

function readAgentPrompt(name) {
  const content = readFileSync(path.join(agentsDir, `${name}.md`), 'utf-8');
  // 移除 frontmatter
  return content.replace(/^---[\s\S]*?---\n/, '').trim();
}

function buildMcpServers() {
  const servers = {};
  if (config.bitbucketUrl && config.bitbucketToken) {
    servers[config.bitbucketMcpServer] = {
      command: 'npx',
      args: ['mcp-bitbucket-server@latest'],
      env: {
        BITBUCKET_URL: config.bitbucketUrl,
        BITBUCKET_TOKEN: config.bitbucketToken,
        NODE_TLS_REJECT_UNAUTHORIZED: '0',
        DOTENV_CONFIG_QUIET: 'true',
      },
    };
  }
  if (config.jiraBaseUrl && config.jiraUsername) {
    servers[config.jiraMcpServer] = {
      command: 'npx',
      args: ['-y', 'mcp-jira-stdio'],
      env: {
        JIRA_BASE_URL: config.jiraBaseUrl,
        JIRA_USERNAME: config.jiraUsername,
        JIRA_PASSWORD: config.jiraPassword,
      },
    };
  }
  return servers;
}

function parseJSON(text) {
  const clean = text.replace(/```json\n?|```\n?/g, '').trim();
  const start = clean.search(/[{\[]/);
  if (start !== -1) {
    const opener = clean[start];
    const closer = opener === '[' ? ']' : '}';
    let depth = 0, inString = false, escape = false;
    for (let i = start; i < clean.length; i++) {
      const ch = clean[i];
      if (escape) { escape = false; continue; }
      if (ch === '\\' && inString) { escape = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === opener) depth++;
      else if (ch === closer && --depth === 0) {
        const candidate = clean.slice(start, i + 1);
        try { return JSON.parse(candidate); }
        catch { return JSON.parse(jsonrepair(candidate)); }
      }
    }
  }
  try { return JSON.parse(clean); }
  catch { return JSON.parse(jsonrepair(clean)); }
}

export async function fullReviewPR({ prId, project, repo, title }) {
  const systemPrompt = readAgentPrompt('review-pr-orchestrator');
  const mcpServers = buildMcpServers();

  const prompt = `執行完整 PR 審查，輸入如下：
${JSON.stringify({ project, repo, prId, title }, null, 2)}

完成所有步驟（取 Jira context、需求檢查、程式碼審查、發佈 comment、更新狀態）後，
回傳 ONLY valid JSON 摘要，不要有 markdown 或前言：
{
  "jiraIssueKey": string | null,
  "jiraSummary": string | null,
  "requirementScore": number | null,
  "requirementVerdict": "PASS" | "NEEDS_CHANGES" | null,
  "missingRequirements": string[],
  "codeScore": number,
  "codeVerdict": "PASS" | "NEEDS_CHANGES",
  "totalScore": number,
  "finalVerdict": "APPROVED" | "NEEDS_WORK",
  "publishLog": [{ "msg": string, "ok": boolean }]
}`;

  console.log(`[fullReviewService] 啟動完整審查 PR #${prId} in ${project}/${repo}`);

  let result = '';
  for await (const message of query({
    prompt,
    options: {
      maxTurns: 30,
      systemPrompt,
      mcpServers,
    },
  })) {
    console.log(`[fullReviewService] 收到事件 type=${message.type ?? 'result'}`);
    if ('result' in message) {
      result = message.result;
      break;
    }
  }

  console.log(`[fullReviewService] 完成，result 長度=${result.length}`);
  if (!result.trim()) throw new Error('fullReviewPR 未收到任何輸出');
  return parseJSON(result);
}
