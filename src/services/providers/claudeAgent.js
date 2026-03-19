/**
 * claudeAgent.js — 使用 Claude Agent SDK + Bitbucket MCP
 */
import { query } from '@anthropic-ai/claude-agent-sdk';
import { jsonrepair } from 'jsonrepair';
import { config } from '../../config.js';
import { retrieveRelevantRules } from '../ragService.js';
import { getAllPRs } from '../bitbucketService.js';
import { buildFullComment, buildAllInlineComments } from '../reviewFormatter.js';

const MCP = config.bitbucketMcpServer;

const T = {
  getInbox:   `mcp__${MCP}__get_inbox_pull_requests`,
  getDiff:    `mcp__${MCP}__get_pull_request_diff`,
  getChanges: `mcp__${MCP}__get_pull_request_changes`,
  addComment: `mcp__${MCP}__add_pr_comment`,
  addInline:  `mcp__${MCP}__add_pr_line_comment`,
  setStatus:  `mcp__${MCP}__update_review_status`,
};

const REVIEW_SYSTEM = `你是一位資深軟體工程師，負責進行嚴謹的程式碼審查。
分析提供的 git diff，並僅回傳有效的 JSON，不要有 markdown 或任何前言。
所有文字欄位（summary、title、description、suggestion、overallComment、positives、suggestions、inlineComments 的 comment）請使用繁體中文。

Schema:
{
  "summary": string,
  "verdict": "APPROVE"|"REQUEST_CHANGES"|"COMMENT",
  "score": number (1-10),
  "categories": {
    "bugs":        { "issues": Issue[] },
    "style":       { "issues": Issue[] },
    "security":    { "issues": Issue[] },
    "performance": { "issues": Issue[] }
  },
  "inlineComments": [{ "file": string, "line": number, "lineType": "ADDED"|"CONTEXT", "comment": string }],
  "overallComment": string,
  "positives": string[],
  "suggestions": string[],
  "_changedFiles": string[]
}

Issue: { "severity":"CRITICAL"|"HIGH"|"MEDIUM"|"LOW", "file":string, "line":string|null, "codeSnippet":string|null, "title":string, "description":string, "suggestion":string }
line：**必須盡量填寫**。只要 diff 中可以定位到該問題所在的函式、方法或陳述式，就必須填入對應行號（填新版檔案中的行號）。僅在問題屬於純架構/設計層級、完全無法對應到任何具體行時才填 null。「在某方法中缺少空值判斷」這類問題必定有明確位置，必須填行號。
codeSnippet：從 diff 中擷取有問題的那幾行原始程式碼（最多 10 行），讓讀者不用打開檔案就能看到問題所在。若無法定位則填 null。
inlineComments 最多 5 則，僅針對 bug 與資安問題。
_changedFiles：列出異動檔案路徑。
overallComment：簡潔的 markdown 摘要，用於發佈至 Bitbucket。

## inlineComments 的 comment 欄位格式（必須嚴格遵守）

所有 comment 使用繁體中文，格式依嚴重程度不同：

### 🔴 CRITICAL / 🟠 HIGH — 必須包含「修改方式」

[等級標籤]

**問題說明**
說明這段程式碼的問題是什麼，以及為什麼這樣寫不好。

**修改方式**
具體說明應該怎麼改，必要時附上修改後的程式碼範例（用 \`\`\` 包覆）。

### 🟡 MEDIUM / 🔵 LOW — 必須包含「建議方向」

[等級標籤]

**問題說明**
說明這段程式碼的問題是什麼，以及為什麼這樣寫不好。

**建議方向**
說明正確的做法或設計思路，幫助作者理解根本原因。

範例（HIGH）：
🟠 HIGH

**問題說明**
\`fetchAllMembers()\` 每次呼叫都會撈取全表資料，當資料量增長後會造成嚴重效能問題。

**修改方式**
\`\`\`js
async function fetchAllMembers(page = 1, limit = 50) {
  return db.query('SELECT * FROM members LIMIT ? OFFSET ?', [limit, (page - 1) * limit]);
}
\`\`\`

範例（MEDIUM）：
🟡 MEDIUM

**問題說明**
變數命名 \`d\` 語意不明，難以從名稱判斷用途。

**建議方向**
改為具描述性的名稱如 \`memberData\`，讓程式碼本身說明意圖。`;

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

function buildMcpServers() {
  if (!config.bitbucketUrl || !config.bitbucketToken) return undefined;
  return {
    [MCP]: {
      command: 'npx',
      args: ['mcp-bitbucket-server@latest'],
      env: {
        BITBUCKET_URL: config.bitbucketUrl,
        BITBUCKET_TOKEN: config.bitbucketToken,
        NODE_TLS_REJECT_UNAUTHORIZED: '0',
        DOTENV_CONFIG_QUIET: 'true',
      },
    },
  };
}

async function runQuery(prompt, options = {}) {
  const mcpServers = buildMcpServers();
  console.log(`[claudeAgent] runQuery() 啟動`);
  let result = '';
  for await (const message of query({
    prompt,
    options: { maxTurns: 15, ...(mcpServers ? { mcpServers } : {}), ...options },
  })) {
    console.log(`[claudeAgent] 收到事件 type=${message.type}`);
    if (message.type === 'system') continue;
    if ('result' in message) {
      console.log(`[claudeAgent] result message: subtype=${message.subtype} is_error=${message.is_error} stop_reason=${message.stop_reason} result長度=${(message.result||'').length}`);
      result = message.result;
      break;
    }
  }
  console.log(`[claudeAgent] runQuery() 結束，result 長度=${result.length}`);
  return result;
}

export async function getPRs() {
  return getAllPRs();
}

export async function reviewPR({ prId, project, repo, title }) {
  const ragContext = await retrieveRelevantRules(`${title} ${project}/${repo}`).catch((e) => {
    console.warn(`[claudeAgent] RAG 查詢失敗：${e.message}`);
    return '';
  });
  console.log(`[claudeAgent] RAG context 長度=${ragContext.length}${ragContext.length === 0 ? '（無相關規則）' : ''}`);
  const text = await runQuery(
    `Review PR #${prId} titled "${title}" in project "${project}", repository "${repo}".
Steps:
1. Call get_pull_request_diff with projectKey="${project}", repositorySlug="${repo}", pullRequestId=${prId}, format="text"
2. Call get_pull_request_changes with same projectKey, repositorySlug, pullRequestId
3. Analyze the diff thoroughly and return ONLY valid JSON with no markdown, following the schema exactly.`,
    { systemPrompt: REVIEW_SYSTEM + ragContext, allowedTools: [T.getDiff, T.getChanges] }
  );
  if (!text || !text.trim()) throw new Error('claudeReviewPR 未收到任何輸出（可能 maxTurns 不足）');
  return parseJSON(text);
}

export async function publishReview({ prId, project, repo, review }) {
  const VERDICT_STATUS = { APPROVE: 'APPROVED', REQUEST_CHANGES: 'NEEDS_WORK' };
  const bbStatus = VERDICT_STATUS[review.verdict];
  const fullComment = buildFullComment(review, '🤖 AI Code Review｜Claude Agent SDK');
  const allInlines = buildAllInlineComments(review);
  const inlineList = allInlines
    .map((ic, i) => `${i + 1}. file="${ic.file}" line=${ic.line} lineType="${ic.lineType || 'ADDED'}" text="${ic.comment.replace(/"/g, "'")}"`)
    .join('\n');
  const text = await runQuery(
    `Post an AI code review to Bitbucket PR #${prId} in project "${project}", repository "${repo}".
Do these steps in order:
1. Post overall comment with text: "${fullComment.replace(/"/g, "'")}"
${inlineList ? `2. Post these inline comments (skip any that fail):\n${inlineList}` : '2. No inline comments to post.'}
${bbStatus ? `3. Update review status to "${bbStatus}". If it fails with "Authors may not update their status", log it as ok=true and skip.` : '3. Skip status update (verdict is COMMENT).'}
After all steps, return ONLY a JSON array of log entries: [{"msg": "...", "ok": true}]`,
    { allowedTools: [T.addComment, T.addInline, T.setStatus] }
  );
  try { return { success: true, log: parseJSON(text) }; }
  catch { return { success: true, log: [{ msg: text, ok: true }] }; }
}

export async function chat({ prTitle, review, messages }) {
  const history = messages.slice(0, -1)
    .map(m => `[${m.role === 'user' ? 'User' : 'Assistant'}]: ${m.content}`)
    .join('\n\n');
  const lastMsg = messages[messages.length - 1];
  const systemPrompt =
    `You are a senior code reviewer. You reviewed PR "${prTitle}" and produced:\n` +
    `${JSON.stringify(review, null, 2)}\n` +
    `Answer in Traditional Chinese. Be specific and reference exact files/lines when relevant.` +
    (history ? `\n\nPrevious conversation:\n${history}` : '');
  return runQuery(lastMsg.content, { systemPrompt, tools: [], maxTurns: 1 });
}
